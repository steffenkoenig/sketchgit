/**
 * Commits made at the same time against a real PostgreSQL: which one moves the branch is decided by
 * the statements in the database, which a mocked Prisma client cannot show.
 * Runs in CI; locally set TEST_DATABASE_URL to a migrated database.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

describe.skipIf(!url)("commits made at the same time (database)", async () => {
  const { prisma } = await import("@/lib/db/prisma");
  const { deleteBranch, ensureRoom, getBranchHeads, loadRoomSnapshot, rollbackBranch, saveCommitWithDelta } = await import("./roomRepository");
  const roomIds: string[] = [];
  let roomId = "";
  let prefix = "";

  const commit = (name: string, ...parents: string[]) => {
    const shas = parents.map((parent) => prefix + parent);
    return saveCommitWithDelta(roomId, {
      sha: prefix + name, parent: shas[0] ?? null, parents: shas, branch: "main", message: name,
      canvas: '{"objects":[]}', ts: 1, isMerge: shas.length > 1,
    });
  };

  beforeEach(async () => {
    prefix = `${randomUUID().slice(0, 8)}-`;
    roomId = `commits-${prefix}room`;
    roomIds.push(roomId);
    await ensureRoom(roomId);
    await commit("base");
  });
  afterAll(async () => {
    await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
    await prisma.$disconnect();
  });

  it("moves the branch to a commit that builds on it", async () => {
    expect(await commit("next", "base")).toEqual({ branchHead: `${prefix}next` });
    expect(await getBranchHeads(roomId)).toEqual({ main: `${prefix}next` });
  });

  it("keeps every commit and lets exactly one move the branch", async () => {
    const names = ["one", "two", "three", "four"];
    const saved = await Promise.all(names.map((name) => commit(name, "base")));
    const { main } = await getBranchHeads(roomId);
    expect(saved.filter(({ branchHead }, index) => branchHead === prefix + names[index])).toHaveLength(1);
    expect(new Set(saved.map(({ branchHead }) => branchHead))).toEqual(new Set([main]));
    expect(await prisma.commit.count({ where: { roomId } })).toBe(5);
    expect((await prisma.roomState.findUnique({ where: { roomId } }))?.headSha).toBe(main);
  });

  it("accepts a merge commit that builds on the branch with its second parent", async () => {
    await commit("theirs", "base");
    expect(await commit("mine", "base")).toEqual({ branchHead: `${prefix}theirs` });
    expect(await commit("merge", "mine", "theirs")).toEqual({ branchHead: `${prefix}merge` });
  });

  it("does not move the branch back when a commit is sent again", async () => {
    await commit("next", "base");
    await commit("last", "next");
    expect(await commit("next", "base")).toEqual({ branchHead: `${prefix}last` });
  });

  it("stores a rollback, and the next commit continues from there", async () => {
    await commit("next", "base");
    expect(await rollbackBranch(roomId, "main", `${prefix}base`)).toBe(true);
    expect((await loadRoomSnapshot(roomId))?.branches).toEqual({ main: `${prefix}base` });
    expect(await commit("other", "base")).toEqual({ branchHead: `${prefix}other` });
  });

  it("deletes a branch, keeps its commits, and opens the main branch from then on", async () => {
    await saveCommitWithDelta(roomId, {
      sha: `${prefix}idea`, parent: `${prefix}base`, parents: [`${prefix}base`], branch: "idea", message: "idea",
      canvas: '{"objects":[]}', ts: 1, isMerge: false,
    });
    expect((await loadRoomSnapshot(roomId))?.HEAD).toBe("idea");

    expect(await deleteBranch(roomId, "idea")).toBe(true);
    const snapshot = await loadRoomSnapshot(roomId);
    expect(snapshot).toMatchObject({ HEAD: "main", branches: { main: `${prefix}base` } });
    expect(snapshot?.branches).not.toHaveProperty("idea");
    expect(Object.keys(snapshot?.commits ?? {})).toContain(`${prefix}idea`);
    expect(await deleteBranch(roomId, "idea")).toBe(false);
  });

  it("deletes a branch of a room without a main branch, but not the only one", async () => {
    await ensureRoom(`${roomId}-2`);
    roomIds.push(`${roomId}-2`);
    for (const branch of ["one", "two"]) {
      await saveCommitWithDelta(`${roomId}-2`, {
        sha: prefix + branch, parent: null, parents: [], branch, message: branch, canvas: '{"objects":[]}', ts: 1, isMerge: false,
      });
    }
    expect(await deleteBranch(`${roomId}-2`, "two")).toBe(true);
    expect(await loadRoomSnapshot(`${roomId}-2`)).toMatchObject({ HEAD: "one", branches: { one: `${prefix}one` } });
    expect(await deleteBranch(`${roomId}-2`, "one")).toBe(false);
  });

  it("does not delete the main branch", async () => {
    expect(await deleteBranch(roomId, "main")).toBe(false);
    expect(await getBranchHeads(roomId)).toEqual({ main: `${prefix}base` });
  });

  it("refuses a rollback to a commit of another room", async () => {
    await ensureRoom(`${roomId}-2`);
    roomIds.push(`${roomId}-2`);
    expect(await rollbackBranch(`${roomId}-2`, "main", `${prefix}base`)).toBe(false);
  });
});

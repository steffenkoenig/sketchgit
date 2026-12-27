/**
 * Which rooms the cleanup deletes, and that using a room counts as activity, against a real database.
 * Runs in CI; locally set TEST_DATABASE_URL to a migrated database.
 */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

const DAY_MS = 24 * 60 * 60 * 1000;

describe.skipIf(!url)("cleanup of inactive rooms (database)", async () => {
  const { prisma } = await import("@/lib/db/prisma");
  const { getUserRooms, pruneInactiveRooms, rollbackBranch, saveCommit, saveCommitWithDelta } =
    await import("./roomRepository");
  const { addComment } = await import("./commentRepository");

  const roomIds: string[] = [];
  const userIds: string[] = [];
  // Far more than 30 days, so that rooms of other test files are never old enough.
  const IDLE_DAYS = 3000;
  const longAgo = () => new Date(Date.now() - (IDLE_DAYS + 1) * DAY_MS);

  async function user(): Promise<string> {
    const { id } = await prisma.user.create({ data: { email: `${randomUUID()}@example.test` } });
    userIds.push(id);
    return id;
  }

  async function oldRoom(ownerId: string | null = null): Promise<string> {
    const id = `retention-${randomUUID()}`;
    roomIds.push(id);
    await prisma.room.create({ data: { id, ownerId, createdAt: longAgo(), updatedAt: longAgo() } });
    return id;
  }

  function commit(sha = randomUUID(), parent: string | null = null) {
    const canvas = JSON.stringify({ version: "5.3.1", objects: [] });
    return { sha, parent, parents: parent ? [parent] : [], message: "m", canvas, branch: "main", ts: Date.now(), isMerge: false };
  }

  async function oldCommit(roomId: string): Promise<void> {
    const { sha } = commit();
    await prisma.commit.create({ data: { sha, roomId, message: "m", branch: "main", canvasJson: {}, createdAt: longAgo() } });
  }

  const age = (id: string) => prisma.room.update({ where: { id }, data: { updatedAt: longAgo() } });
  const touched = async (id: string) => (await prisma.room.findUniqueOrThrow({ where: { id } })).updatedAt > longAgo();
  const exists = async (id: string) => (await prisma.room.count({ where: { id } })) === 1;

  afterAll(async () => {
    await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("deletes only idle rooms that nobody signed in has drawn in", async () => {
    const owner = await user();
    const recentCommit = await oldRoom();
    await saveCommit(recentCommit, commit());
    await age(recentCommit);
    const anonymous = await oldRoom();
    await oldCommit(anonymous);
    const owned = await oldRoom(owner);
    await oldCommit(owned);
    const ownedEmpty = await oldRoom(owner);
    const member = await oldRoom();
    await oldCommit(member);
    await prisma.roomMembership.create({ data: { roomId: member, userId: owner, role: "EDITOR" } });
    const commented = await oldRoom(owner);
    await addComment(commented, { x: 1, y: 1, text: "t", authorId: owner, guestName: "g" });
    await age(commented);

    await pruneInactiveRooms(IDLE_DAYS);

    expect(await exists(recentCommit)).toBe(true);
    expect(await exists(anonymous)).toBe(false);
    expect(await exists(owned)).toBe(true);
    expect(await exists(ownedEmpty)).toBe(false);
    expect(await exists(member)).toBe(true);
    expect(await exists(commented)).toBe(true);
  });

  it("counts commits, rollbacks and comments as activity", async () => {
    const roomId = await oldRoom();
    const first = commit();
    await saveCommit(roomId, first);
    expect(await touched(roomId)).toBe(true);

    await age(roomId);
    await saveCommitWithDelta(roomId, commit(randomUUID(), first.sha));
    expect(await touched(roomId)).toBe(true);

    await age(roomId);
    expect(await rollbackBranch(roomId, "main", first.sha)).toBe(true);
    expect(await touched(roomId)).toBe(true);

    await age(roomId);
    await addComment(roomId, { x: 1, y: 1, text: "t", authorId: null, guestName: "g" });
    expect(await touched(roomId)).toBe(true);
  });

  it("lists the rooms of a person by their last activity", async () => {
    const owner = await user();
    const older = await oldRoom(owner);
    const newer = await oldRoom(owner);
    await prisma.commit.create({
      data: { sha: randomUUID(), roomId: older, message: "m", branch: "main", canvasJson: {} },
    });

    expect((await getUserRooms(owner)).map((room) => room.id)).toEqual([older, newer]);
  });
});

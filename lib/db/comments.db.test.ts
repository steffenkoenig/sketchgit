/** Comments against a real PostgreSQL. Runs in CI; locally set TEST_DATABASE_URL to a migrated database. */
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

describe.skipIf(!url)("comments (database)", async () => {
  const { prisma } = await import("@/lib/db/prisma");
  const { ensureRoom } = await import("./roomRepository");
  const { addComment, deleteComment, listComments, resolveComment } = await import("./commentRepository");
  const ids: string[] = [];
  let roomId = "";

  const write = async (text: string, parentId?: string, authorId: string | null = null) => {
    const comment = await addComment(roomId, { x: 1.5, y: -2, text, parentId, authorId, guestName: "Bert" });
    if (typeof comment === "string") throw new Error(comment);
    return comment;
  };

  beforeEach(async () => {
    roomId = `comments-${randomUUID()}`;
    ids.push(roomId, `${roomId}-2`);
    await ensureRoom(roomId);
    await ensureRoom(`${roomId}-2`);
  });
  afterAll(async () => {
    await prisma.room.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it("keeps comments and answers of the room in order", async () => {
    const first = await write("first");
    await write("answer", first.id);
    expect(await listComments(roomId)).toMatchObject([
      { text: "first", x: 1.5, y: -2, author: "Bert", isGuest: true, isResolved: false, parentId: null },
      { text: "answer", parentId: first.id },
    ]);
    expect(await listComments(`${roomId}-2`)).toEqual([]);
  });

  it("opens a resolved comment again when somebody answers", async () => {
    const { id } = await write("first");
    expect(await resolveComment(roomId, id, true)).toBe(true);
    expect((await listComments(roomId))[0].isResolved).toBe(true);
    const answer = await write("but", id);
    expect((await listComments(roomId))[0].isResolved).toBe(false);
    // An answer is no place for further answers.
    expect(await addComment(roomId, { x: 0, y: 0, text: "x", parentId: answer.id, authorId: null, guestName: "" })).toBe("no-parent");
  });

  it("does not touch comments through another room", async () => {
    const { id } = await write("first");
    expect(await addComment(`${roomId}-2`, { x: 0, y: 0, text: "x", parentId: id, authorId: null, guestName: "" })).toBe("no-parent");
    expect(await resolveComment(`${roomId}-2`, id, true)).toBe(false);
    expect(await deleteComment(`${roomId}-2`, id)).toBe(false);
    expect(await listComments(roomId)).toMatchObject([{ isResolved: false }]);
  });

  it("deletes a comment with its answers", async () => {
    const { id } = await write("first");
    await write("answer", id);
    expect(await deleteComment(roomId, id)).toBe(true);
    expect(await listComments(roomId)).toEqual([]);
  });

  it("forgets the name when the author deletes the account", async () => {
    const user = await prisma.user.create({ data: { name: "Anna", email: `${randomUUID()}@example.org` } });
    await write("first", undefined, user.id);
    expect(await listComments(roomId)).toMatchObject([{ author: "Anna", isGuest: false }]);
    await prisma.user.delete({ where: { id: user.id } });
    expect(await listComments(roomId)).toMatchObject([{ author: null, isGuest: false, text: "first" }]);
  });

  it("takes no more than 500 comments", async () => {
    await prisma.comment.createMany({ data: Array.from({ length: 500 }, () => ({ roomId, x: 0, y: 0, text: "x" })) });
    expect(await addComment(roomId, { x: 0, y: 0, text: "x", authorId: null, guestName: "" })).toBe("full");
  });
});

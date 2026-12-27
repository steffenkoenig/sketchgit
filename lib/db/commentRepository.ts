/**
 * commentRepository – comments at a point of a room's drawing.
 */
import { prismaWrite } from "@/lib/db/prisma";
import { touchRoom } from "@/lib/db/roomRepository";
import { MAX_COMMENTS, type RoomComment } from "@/lib/sketchgit/comments";

const FIELDS = {
  id: true, parentId: true, x: true, y: true, text: true, guestName: true, resolvedAt: true, createdAt: true,
  author: { select: { name: true } },
} as const;

interface Row {
  id: string;
  parentId: string | null;
  x: number;
  y: number;
  text: string;
  guestName: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  author: { name: string | null } | null;
}

function toComment({ guestName, resolvedAt, createdAt, author, ...row }: Row): RoomComment {
  return {
    ...row,
    author: author ? (author.name ?? "") : guestName,
    isGuest: author === null && guestName !== null,
    isResolved: resolvedAt !== null,
    ts: createdAt.getTime(),
  };
}

/** All comments of a room, oldest first. Not from the replica, so that people see their own comment at once. */
export async function listComments(roomId: string): Promise<RoomComment[]> {
  const rows = await prismaWrite.comment.findMany({
    where: { roomId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: MAX_COMMENTS, select: FIELDS,
  });
  return rows.map(toComment);
}

export interface NewComment {
  x: number;
  y: number;
  text: string;
  parentId?: string | null;
  authorId: string | null;
  /** Used only for people without an account. */
  guestName: string;
}

/** @returns "full" when the room has no space left, "no-parent" when the comment to answer is gone */
export async function addComment(roomId: string, comment: NewComment): Promise<RoomComment | "full" | "no-parent"> {
  const { x, y, text, parentId = null, authorId, guestName } = comment;
  if ((await prismaWrite.comment.count({ where: { roomId } })) >= MAX_COMMENTS) return "full";
  if (parentId !== null) {
    // An answer opens a resolved comment again, otherwise nobody would see it.
    const { count } = await prismaWrite.comment.updateMany({
      where: { id: parentId, roomId, parentId: null }, data: { resolvedAt: null },
    });
    if (count === 0) return "no-parent";
  }
  const row = await prismaWrite.comment.create({
    data: { roomId, parentId, x, y, text, authorId, guestName: authorId === null ? guestName : null },
    select: FIELDS,
  });
  await touchRoom(roomId);
  return toComment(row);
}

/** @returns false when the room has no such comment */
export async function resolveComment(roomId: string, id: string, isResolved: boolean): Promise<boolean> {
  const { count } = await prismaWrite.comment.updateMany({
    where: { id, roomId, parentId: null }, data: { resolvedAt: isResolved ? new Date() : null },
  });
  return count > 0;
}

/** Deletes a comment with its answers. @returns false when the room has no such comment */
export async function deleteComment(roomId: string, id: string): Promise<boolean> {
  const { count } = await prismaWrite.comment.deleteMany({ where: { id, roomId } });
  return count > 0;
}

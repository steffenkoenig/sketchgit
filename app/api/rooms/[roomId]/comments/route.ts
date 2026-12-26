/**
 * GET  /api/rooms/[roomId]/comments – all comments of the room, oldest first
 * POST /api/rooms/[roomId]/comments – write a comment at a point of the drawing, or answer one
 *
 * Body: `{ x, y, text, parentId?, guestName? }`
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { mutableHeaders } from "@/lib/api/cacheHeaders";
import { addComment, listComments } from "@/lib/db/commentRepository";
import { ensureRoom } from "@/lib/db/roomRepository";
import { broadcastToRoom } from "@/lib/server/wsRoomBroadcaster";
import { MAX_COMMENT_LENGTH } from "@/lib/sketchgit/comments";
import { accessRoom } from "@/lib/server/requestAccess";

/** Comments belong to a place in the room, not to a branch. */
const COMMENTS = { isWholeRoom: true, mayBeNew: true };

type Params = { params: Promise<{ roomId: string }> };

const MAX_COORDINATE = 1e7;
const coordinate = z.number().min(-MAX_COORDINATE).max(MAX_COORDINATE);

export const CommentRequestSchema = z.object({
  x: coordinate,
  y: coordinate,
  text: z.string().trim().min(1).max(MAX_COMMENT_LENGTH),
  parentId: z.string().max(64).optional(),
  guestName: z.string().trim().max(100).default(""),
});

export async function GET(req: NextRequest, { params }: Params) {
  const access = await accessRoom(req, (await params).roomId, { needs: "read", ...COMMENTS });
  if (access.refusal) return access.refusal;
  return NextResponse.json({ comments: await listComments(access.roomId) }, { headers: mutableHeaders() });
}

export async function POST(req: NextRequest, { params }: Params) {
  const body: unknown = await req.json().catch(() => null);
  if (body === null) return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  const v = validate(CommentRequestSchema, body);
  if (!v.success) return v.response;

  const access = await accessRoom(req, (await params).roomId, { needs: "write", ...COMMENTS });
  if (access.refusal) return access.refusal;
  const { roomId, userId } = access;

  // A comment can be the first thing in a room.
  await ensureRoom(roomId, userId);
  const comment = await addComment(roomId, { ...v.data, authorId: userId });
  if (comment === "full") return apiError(ApiErrorCode.TOO_MANY_COMMENTS, "The room has too many comments", 409);
  if (comment === "no-parent") return apiError(ApiErrorCode.NOT_FOUND, "Comment not found", 404);

  broadcastToRoom(roomId, { type: "comments-changed" });
  return NextResponse.json({ comment }, { status: 201 });
}

/**
 * PATCH  /api/rooms/[roomId]/comments/[commentId] – resolve a comment or open it again: `{ isResolved }`
 * DELETE /api/rooms/[roomId]/comments/[commentId] – delete a comment with its answers
 *
 * Like the drawing itself, comments belong to the room: whoever may draw may do both.
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { deleteComment, resolveComment } from "@/lib/db/commentRepository";
import { broadcastToRoom } from "@/lib/server/wsRoomBroadcaster";
import { accessRoom } from "@/lib/server/requestAccess";

/** Comments belong to a place in the room, not to a branch. */
const COMMENTS = { isWholeRoom: true, mayBeNew: true };

type Params = { params: Promise<{ roomId: string; commentId: string }> };

export const ResolveCommentSchema = z.object({ isResolved: z.boolean() });

function answer(roomId: string, isDone: boolean): NextResponse {
  if (!isDone) return apiError(ApiErrorCode.NOT_FOUND, "Comment not found", 404);
  broadcastToRoom(roomId, { type: "comments-changed" });
  return new NextResponse(null, { status: 204 });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const body: unknown = await req.json().catch(() => null);
  if (body === null) return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  const v = validate(ResolveCommentSchema, body);
  if (!v.success) return v.response;

  const { roomId, commentId } = await params;
  const access = await accessRoom(req, roomId, { needs: "write", ...COMMENTS });
  if (access.refusal) return access.refusal;
  return answer(access.roomId, await resolveComment(access.roomId, commentId, v.data.isResolved));
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const { roomId, commentId } = await params;
  const access = await accessRoom(req, roomId, { needs: "write", ...COMMENTS });
  if (access.refusal) return access.refusal;
  return answer(access.roomId, await deleteComment(access.roomId, commentId));
}

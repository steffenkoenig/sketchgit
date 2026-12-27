/**
 * DELETE /api/rooms/[roomId]/members/me – leave a drawing. No password is asked for: somebody who
 * no longer knows it can still take the drawing out of their list.
 *
 * Errors: 401 not signed in · 404 not a member · 409 the one who made it (delete it instead)
 */
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthSession } from "@/lib/authTypes";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { resolveRoomId } from "@/lib/db/roomRepository";
import { leaveRoom } from "@/lib/db/roomLifecycle";
import { broadcastToRoom } from "@/lib/server/wsRoomBroadcaster";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const userId = getAuthSession(await auth())?.user.id;
  if (!userId) return apiError(ApiErrorCode.UNAUTHENTICATED, "Unauthenticated", 401);

  const roomId = await resolveRoomId((await params).roomId);
  const result = roomId ? await leaveRoom(roomId, userId) : "not-a-member";
  if (result === "creator") {
    return apiError(ApiErrorCode.FORBIDDEN, "You made this drawing: delete it instead", 409);
  }
  if (!roomId || result === "not-a-member") {
    return apiError(ApiErrorCode.NOT_FOUND, "You are not a member of this room", 404);
  }
  // Open tabs of this person lose what the membership gave them.
  broadcastToRoom(roomId, { type: "access-changed" });
  return new NextResponse(null, { status: 204 });
}

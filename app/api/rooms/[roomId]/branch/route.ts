/**
 * POST /api/rooms/[roomId]/branch
 *
 * Records a branch checkout, rollback or deletion and broadcasts it to room members
 * via WebSocket.
 *
 * Body: `{ clientId, senderName?, senderColor?, branch, headSha, isRollback?, isDeleted?, detached? }`
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { broadcastToRoom, updateWsClientState, schedulePresenceBroadcast } from "@/lib/server/wsRoomBroadcaster";
import { WsBranchUpdateSchema } from "@/lib/api/wsSchemas";
import { checkRoomAccess, appendRoomEvent, deleteBranch, rollbackBranch } from "@/lib/db/roomRepository";
import { auth } from "@/lib/auth";
import { getAuthSession } from "@/lib/authTypes";
import { hasValidRoomUnlock, ROOM_UNLOCK_COOKIE_NAME } from "@/lib/server/roomPasswordCookie";

export const BranchRequestSchema = WsBranchUpdateSchema.extend({
  clientId: z.string().min(1).max(64),
  senderName: z.string().max(100).optional(),
  senderColor: z.string().max(20).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId } = await params;

  const body: unknown = await req.json().catch(() => null);
  if (body === null) {
    return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  }

  const v = validate(BranchRequestSchema, body);
  if (!v.success) return v.response;

  const { clientId, senderName, senderColor, branch, headSha, isRollback, isDeleted, detached } = v.data;

  // Access control
  const session = await auth();
  const authSession = getAuthSession(session);
  const hasPasswordUnlock = hasValidRoomUnlock(req.cookies.get(ROOM_UNLOCK_COOKIE_NAME)?.value, roomId);
  const access = await checkRoomAccess(roomId, authSession?.user.id ?? null, hasPasswordUnlock);
  if (!access.allowed) {
    if (access.reason === "PASSWORD_REQUIRED") {
      return apiError(ApiErrorCode.ROOM_PASSWORD_REQUIRED, "This room requires a password", 401);
    }
    return apiError(ApiErrorCode.FORBIDDEN, "Access denied", 403);
  }
  if (access.role === "VIEWER") {
    return apiError(ApiErrorCode.FORBIDDEN, "Read-only access", 403);
  }

  if (isRollback && branch && !(await rollbackBranch(roomId, branch, headSha))) {
    return apiError(ApiErrorCode.VALIDATION_ERROR, "The room has no such branch or commit", 422);
  }

  if (isDeleted && !(branch && (await deleteBranch(roomId, branch)))) {
    return apiError(ApiErrorCode.VALIDATION_ERROR, "The room has no such branch, or it cannot be deleted", 422);
  }

  // P079 – update the WS client's branch position for presence accuracy
  if (branch && !isDeleted) {
    updateWsClientState(roomId, clientId, {
      currentBranch: branch,
      currentHeadSha: headSha,
    });
    schedulePresenceBroadcast(roomId);
  }

  // P074 – append branch event to activity log (non-blocking)
  if (!isDeleted) {
    const evType = isRollback ? "ROLLBACK" : "BRANCH_CHECKOUT";
    void appendRoomEvent(roomId, evType, authSession?.user.id ?? null, {
      branch,
      headSha,
    }).catch(() => {});
  }

  // Broadcast to room members
  broadcastToRoom(
    roomId,
    {
      type: "branch-update",
      branch,
      headSha,
      isRollback: isRollback ?? false,
      isDeleted: isDeleted ?? false,
      detached: detached ?? false,
      senderId: clientId,
      senderName: senderName ?? "User",
      senderColor: senderColor ?? "#7c6eff",
      roomId,
    },
    clientId,
  );

  return new NextResponse(null, { status: 204 });
}

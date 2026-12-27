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
import { appendRoomEvent, deleteBranch, rollbackBranch } from "@/lib/db/roomRepository";
import { getVisibleShas } from "@/lib/db/visibleCommits";
import { accessRoom, mayUseBranch } from "@/lib/server/requestAccess";

export const BranchRequestSchema = WsBranchUpdateSchema.extend({
  clientId: z.string().min(1).max(64),
  senderName: z.string().max(100).optional(),
  senderColor: z.string().max(20).optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId: roomIdOrSlug } = await params;

  const body: unknown = await req.json().catch(() => null);
  if (body === null) {
    return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  }

  const v = validate(BranchRequestSchema, body);
  if (!v.success) return v.response;

  const { clientId, senderName, senderColor, branch, headSha, isRollback, isDeleted, detached } = v.data;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "write", mayBeNew: true });
  if (access.refusal) return access.refusal;
  const { roomId, userId } = access;
  if (access.allowedBranches) {
    // Guests of a branch work on it: they neither delete it nor bring in commits from elsewhere.
    const shas = await getVisibleShas(roomId, access);
    if (isDeleted || !mayUseBranch(access, branch) || (headSha && !shas?.has(headSha))) {
      return apiError(ApiErrorCode.FORBIDDEN, "The share link does not cover this", 403);
    }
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
    }, access.linkId);
    schedulePresenceBroadcast(roomId);
  }

  // P074 – append branch event to activity log (non-blocking)
  const moved = isRollback ? "ROLLBACK" : "BRANCH_CHECKOUT";
  void appendRoomEvent(roomId, isDeleted ? "BRANCH_DELETE" : moved, userId, {
    branch,
    // The head in the request is where the sender is, not that of a deleted branch.
    ...(isDeleted ? {} : { headSha }),
  }).catch(() => {});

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

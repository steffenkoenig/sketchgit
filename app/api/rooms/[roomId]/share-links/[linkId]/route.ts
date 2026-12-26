/**
 * DELETE /api/rooms/[roomId]/share-links/[linkId]
 *
 * P091 – Revoke a single share link by its ID.
 *
 * Auth: room OWNER only.
 * Returns: { revoked: true }
 */
import { NextRequest, NextResponse } from "next/server";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { revokeShareLink } from "@/lib/db/roomRepository";
import { accessRoom } from "@/lib/server/requestAccess";
import { broadcastToRoom } from "@/lib/server/wsRoomBroadcaster";

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string; linkId: string }> },
) {
  const { roomId: roomIdOrSlug, linkId } = await params;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "own" });
  if (access.refusal) return access.refusal;
  const { roomId } = access;


  const deleted = await revokeShareLink(linkId, roomId);
  if (!deleted) {
    return apiError(ApiErrorCode.NOT_FOUND, "Share link not found", 404);
  }

  // Guests of a revoked link leave at once.
  broadcastToRoom(roomId, { type: "access-changed" });
  return NextResponse.json({ revoked: true });
}

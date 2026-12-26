/**
 * GET /api/rooms/[roomId]/members
 *
 * P091 – List the explicit memberships (and their roles) for a room.
 * Owner-only: membership lists are not exposed to non-owners.
 */
import { NextRequest, NextResponse } from "next/server";
import { listRoomMembers } from "@/lib/db/roomRepository";
import { accessRoom } from "@/lib/server/requestAccess";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId: roomIdOrSlug } = await params;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "own" });
  if (access.refusal) return access.refusal;
  const { roomId } = access;


  const members = await listRoomMembers(roomId);
  return NextResponse.json({ members });
}

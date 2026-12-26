/**
 * POST /api/rooms/[roomId]/object-unlock
 *
 * Broadcasts an object-unlock notification (P067) to all room members,
 * indicating that the requesting client has deselected canvas objects.
 *
 * Body: `{ clientId }`
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { accessRoom, broadcastFrom } from "@/lib/server/requestAccess";

export const ObjectUnlockRequestSchema = z.object({
  clientId: z.string().min(1).max(64),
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

  const v = validate(ObjectUnlockRequestSchema, body);
  if (!v.success) return v.response;

  const { clientId } = v.data;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "write", mayBeNew: true });
  if (access.refusal) return access.refusal;
  const { roomId } = access;

  broadcastFrom(
    access,
    {
      type: "object-unlock",
      senderId: clientId,
      roomId,
    },
    clientId,
  );

  return new NextResponse(null, { status: 204 });
}

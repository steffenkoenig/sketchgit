/**
 * POST /api/rooms/[roomId]/cursor
 *
 * Relays a cursor position update to all other room members via WebSocket.
 *
 * Body: `{ clientId, senderName?, senderColor?, x, y }`
 *
 * Note: cursor events are high-frequency (up to 10 Hz).  The client is
 * responsible for throttling before calling this endpoint.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { WsCursorSchema } from "@/lib/api/wsSchemas";
import { accessRoom, broadcastFrom } from "@/lib/server/requestAccess";

export const CursorRequestSchema = WsCursorSchema.extend({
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

  const v = validate(CursorRequestSchema, body);
  if (!v.success) return v.response;

  const { clientId, senderName, senderColor, x, y } = v.data;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "join", mayBeNew: true });
  if (access.refusal) return access.refusal;
  const { roomId } = access;

  broadcastFrom(
    access,
    {
      type: "cursor",
      x,
      y,
      senderId: clientId,
      senderName: senderName ?? "User",
      senderColor: senderColor ?? "#7c6eff",
      roomId,
    },
    clientId,
  );

  return new NextResponse(null, { status: 204 });
}

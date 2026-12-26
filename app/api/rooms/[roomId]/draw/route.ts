/**
 * POST /api/rooms/[roomId]/draw
 *
 * Accepts a canvas draw or draw-delta event from a client and broadcasts it
 * to all other room members via WebSocket.
 *
 * Body (discriminated by `type`):
 *   - `{ type: "draw", clientId, canvas }` – full canvas state
 *   - `{ type: "draw-delta", clientId, added, modified, removed }` – incremental patch
 *
 * The originating client is excluded from the broadcast to prevent echo.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { WsDrawSchema, WsDrawDeltaSchema } from "@/lib/api/wsSchemas";
import { accessRoom, broadcastFrom } from "@/lib/server/requestAccess";

export const DrawRequestSchema = z.discriminatedUnion("type", [
  WsDrawSchema.extend({ clientId: z.string().min(1).max(64) }),
  WsDrawDeltaSchema.extend({ clientId: z.string().min(1).max(64) }),
]);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId: roomIdOrSlug } = await params;

  const body: unknown = await req.json().catch(() => null);
  if (body === null) {
    return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  }

  const v = validate(DrawRequestSchema, body);
  if (!v.success) return v.response;

  const { clientId, ...event } = v.data;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "write", mayBeNew: true });
  if (access.refusal) return access.refusal;

  // Broadcast the draw event to other room members, excluding the sender.
  broadcastFrom(access, { ...event, type: event.type as "draw" | "draw-delta", senderId: clientId }, clientId);

  return new NextResponse(null, { status: 204 });
}

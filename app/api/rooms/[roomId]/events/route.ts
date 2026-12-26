/**
 * GET /api/rooms/[roomId]/events?take=100&cursor=<isoDate>
 *
 * P074 – Return the recent activity feed for a room (audit log).
 *
 * Auth: authenticated users who are room members (or any authenticated user
 * for public rooms). Unauthenticated requests receive 401.
 *
 * Pagination: cursor-based via `cursor` (ISO timestamp of the oldest event
 * returned so far). Pass `cursor` from the previous response's
 * `nextCursor` to fetch older events.
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { getRoomEvents } from "@/lib/db/roomRepository";
import { accessRoom } from "@/lib/server/requestAccess";

export const EventsQuerySchema = z.object({
  take: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().datetime().optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId: roomIdOrSlug } = await params;

  // Parse query params
  const url = new URL(req.url);
  const rawQuery = Object.fromEntries(url.searchParams);
  const v = validate(EventsQuerySchema, rawQuery);
  if (!v.success) return v.response;
  const { take, cursor } = v.data;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "read", isWholeRoom: true, isSignedIn: true });
  if (access.refusal) return access.refusal;
  const { roomId } = access;

  const events = await getRoomEvents(roomId, take, cursor);

  // Derive nextCursor from the oldest returned event
  const nextCursor =
    events.length === take
      ? events[events.length - 1]!.createdAt.toISOString()
      : null;

  return NextResponse.json({ events, nextCursor });
}

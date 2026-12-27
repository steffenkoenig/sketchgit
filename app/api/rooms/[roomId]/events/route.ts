/**
 * GET /api/rooms/[roomId]/events?take=100&cursor=<isoDate>
 *
 * P074 – Return the recent activity feed for a room (audit log).
 *
 * Auth: authenticated users who are room members (or any authenticated user
 * for public rooms). Unauthenticated requests receive 401.
 * Guests whose share link covers a part of the room receive 403.
 * Role changes are listed for owners only.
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

/** Only what the activity view shows leaves the server, whatever a payload holds. */
const PUBLIC_FIELDS = ["branch", "headSha", "sha", "message", "displayName", "isPublic", "role", "memberName"];

function publicPayload(payload: unknown): Record<string, unknown> {
  return Object.fromEntries(Object.entries(payload ?? {}).filter(([key]) => PUBLIC_FIELDS.includes(key)));
}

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

  // The list of members and their roles is for owners only, and so are changes to it.
  const events = await getRoomEvents(roomId, take, cursor, { withRoleChanges: access.role === "OWNER" });

  // Derive nextCursor from the oldest returned event
  const nextCursor =
    events.length === take
      ? events[events.length - 1]!.createdAt.toISOString()
      : null;

  return NextResponse.json({
    events: events.map(({ actor, payload, ...event }) => ({
      ...event,
      actorName: actor?.name ?? null,
      payload: publicPayload(payload),
    })),
    nextCursor,
  });
}

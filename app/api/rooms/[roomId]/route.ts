/**
 * PATCH /api/rooms/[roomId]
 *
 * P049 – Set or clear a memorable slug for a room.
 * Give the drawing a name people read (`name`).
 * P093 – Set, change, or clear a room password.
 * Open the room to everyone who has the address, or only to members and people with a share link.
 * Only the room owner (or a user with OWNER membership role) may update them. A room without an owner stays public.
 *
 * Body: { name?: string | null, slug?: string | null, password?: string | null, isPublic?: boolean }
 *   - slug must be 3–50 lowercase alphanumeric + hyphens, no leading/trailing hyphens.
 *   - slug: null clears the slug.
 *   - password: a string (4–200 chars) sets/changes the password; null clears
 *     password protection entirely; omitted (undefined) leaves it unchanged.
 *
 * Errors:
 *   - 401  Unauthenticated
 *   - 403  Not the room owner
 *   - 404  Room not found
 *   - 409  Slug already taken (Prisma unique constraint)
 *   - 422  Zod validation failure
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { getRoomSettings, updateRoomSlug, setRoomPassword, setRoomVisibility, appendRoomEvent } from "@/lib/db/roomRepository";
import { deleteRoom, setRoomName } from "@/lib/db/roomLifecycle";
import { RoomNameSchema } from "@/lib/api/roomName";
import { hashPassword } from "@/lib/passwordHashing";
import { mutableHeaders } from "@/lib/api/cacheHeaders";
import { accessRoom } from "@/lib/server/requestAccess";
import { cleanupAfterDays } from "@/lib/server/retention";
import { broadcastToRoom } from "@/lib/server/wsRoomBroadcaster";

export const PatchRoomSchema = z.object({
  slug: z
    .string()
    .min(3, "Slug must be at least 3 characters.")
    .max(50, "Slug must be at most 50 characters.")
    .regex(
      /^[a-z0-9][a-z0-9-]*[a-z0-9]$/,
      "Slug must contain only lowercase letters, numbers, and hyphens, and cannot start or end with a hyphen.",
    )
    .nullable()
    .optional(),
  password: z
    .string()
    .min(4, "Password must be at least 4 characters.")
    .max(200, "Password must be at most 200 characters.")
    .nullable()
    .optional(),
  isPublic: z.boolean().optional(),
  name: RoomNameSchema.optional(),
});

/**
 * GET /api/rooms/[roomId] – who can open the room, whether the one who asks may change that, and
 * after how many idle days the room is deleted (null: never, or not by this deployment).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const access = await accessRoom(req, (await params).roomId, { needs: "read" });
  if (access.refusal) return access.refusal;
  const settings = await getRoomSettings(access.roomId);
  // Only rooms of people who were not signed in are deleted once they have been used.
  const retentionDays = settings?.hasOwner ? null : cleanupAfterDays();
  return NextResponse.json(
    { ...settings, isOwner: access.role === "OWNER", ...(retentionDays !== null && { retentionDays }) },
    { headers: mutableHeaders() },
  );
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const access = await accessRoom(req, (await params).roomId, { needs: "own" });
  if (access.refusal) return access.refusal;
  const { roomId } = access;

  const body: unknown = await req.json().catch(() => null);
  if (body === null) {
    return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  }

  const v = validate(PatchRoomSchema, body);
  if (!v.success) return v.response;

  if (Object.values(v.data).every((value) => value === undefined)) {
    return apiError(ApiErrorCode.VALIDATION_ERROR, "No fields to update", 422);
  }

  const responseExtra: { passwordProtected?: boolean; isPublic?: boolean; name?: string | null } = {};

  if (v.data.name !== undefined) {
    await setRoomName(roomId, v.data.name);
    responseExtra.name = v.data.name;
  }

  if (v.data.isPublic !== undefined) {
    if (await setRoomVisibility(roomId, v.data.isPublic)) {
      void appendRoomEvent(roomId, "VISIBILITY_CHANGE", access.userId, { isPublic: v.data.isPublic }).catch(() => {});
    }
    // Whoever has no access any more leaves at once; guests of a link get the part it covers.
    broadcastToRoom(roomId, { type: "access-changed" });
    responseExtra.isPublic = v.data.isPublic;
  }

  if (v.data.password !== undefined) {
    const passwordHash = v.data.password === null ? null : await hashPassword(v.data.password);
    await setRoomPassword(roomId, passwordHash);
    responseExtra.passwordProtected = v.data.password !== null;
  }

  if (v.data.slug === undefined) {
    return NextResponse.json({ id: roomId, ...responseExtra });
  }

  try {
    const updated = await updateRoomSlug(roomId, v.data.slug);
    return NextResponse.json({ ...updated, ...responseExtra });
  } catch (err: unknown) {
    // Prisma unique-constraint violation (P2002) → slug already in use.
    if ((err as { code?: string }).code === "P2002") {
      return apiError(ApiErrorCode.SLUG_ALREADY_TAKEN, "Slug is already taken.", 409);
    }
    return apiError(ApiErrorCode.INTERNAL_ERROR, "Internal server error", 500);
  }
}

/**
 * DELETE /api/rooms/[roomId] – the owner deletes the drawing with all its versions. Everybody who has
 * it open is told and disconnected, and its address cannot be used for a new one.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const access = await accessRoom(req, (await params).roomId, { needs: "own" });
  if (access.refusal) {
    // Deleted already: there is nothing to delete.
    return access.refusal.status === 410 ? apiError(ApiErrorCode.ROOM_NOT_FOUND, "Room not found", 404) : access.refusal;
  }
  await deleteRoom(access.roomId);
  // Every connection is checked again, finds the room deleted and is closed.
  broadcastToRoom(access.roomId, { type: "access-changed" });
  return new NextResponse(null, { status: 204 });
}

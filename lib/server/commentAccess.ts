/**
 * commentAccess – who asks for the comments of a room, and whether they may.
 */
import type { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthSession } from "@/lib/authTypes";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { checkRoomAccess, resolveRoomId } from "@/lib/db/roomRepository";
import { hasValidRoomUnlock, ROOM_UNLOCK_COOKIE_NAME } from "@/lib/server/roomPasswordCookie";

/** Ids the client gives to new rooms. */
const NEW_ROOM_ID = /^[a-zA-Z0-9_-]{1,40}$/;

type Access = { roomId: string; userId: string | null; refusal?: undefined } | { refusal: NextResponse };

/** @param isWriting viewers may read comments, but not write, resolve or delete them */
export async function accessToComments(req: NextRequest, roomIdOrSlug: string, isWriting: boolean): Promise<Access> {
  const known = await resolveRoomId(roomIdOrSlug);
  if (!known && !NEW_ROOM_ID.test(roomIdOrSlug)) {
    return { refusal: apiError(ApiErrorCode.ROOM_NOT_FOUND, "Room not found", 404) };
  }
  const roomId = known ?? roomIdOrSlug;
  const userId = getAuthSession(await auth())?.user.id ?? null;
  const hasUnlock = hasValidRoomUnlock(req.cookies.get(ROOM_UNLOCK_COOKIE_NAME)?.value, roomId);
  const access = await checkRoomAccess(roomId, userId, hasUnlock);
  if (!access.allowed) {
    return {
      refusal: access.reason === "PASSWORD_REQUIRED"
        ? apiError(ApiErrorCode.ROOM_PASSWORD_REQUIRED, "This room requires a password", 401)
        : apiError(ApiErrorCode.FORBIDDEN, "Access denied", 403),
    };
  }
  if (isWriting && access.role === "VIEWER") {
    return { refusal: apiError(ApiErrorCode.FORBIDDEN, "Read-only access", 403) };
  }
  return { roomId, userId };
}

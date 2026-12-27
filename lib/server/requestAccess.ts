/**
 * requestAccess – who sends a request about a room, and whether they may.
 */
import type { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthSession } from "@/lib/authTypes";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { isRoomDeleted, resolveRoomId } from "@/lib/db/roomRepository";
import type { WsMessage } from "@/lib/sketchgit/types";
import { resolveAccess, type GrantedAccess } from "./roomAccess";
import { broadcastToRoom } from "./wsRoomBroadcaster";

/** Ids the client gives to new rooms. */
const NEW_ROOM_ID = /^[a-zA-Z0-9_-]{1,40}$/;

export interface Requirements {
  /**
   * read – see the room or the shared part of it
   * join – be there with the others: pointer, name, presenting
   * write – change the drawing
   * own – manage the room, signed in
   */
  needs: "read" | "join" | "write" | "own";
  /** For everything that is about the room as a whole, not about branches or commits. */
  isWholeRoom?: boolean;
  isSignedIn?: boolean;
  /** The request makes sense for a room nobody has saved anything in yet. */
  mayBeNew?: boolean;
}

export type RequestAccess =
  | (GrantedAccess & { roomId: string; userId: string | null; refusal?: undefined })
  | { refusal: NextResponse };

function refusalFor(reason: string): NextResponse {
  if (reason === "ROOM_DELETED") return apiError(ApiErrorCode.ROOM_DELETED, "This drawing was deleted", 410);
  if (reason === "PASSWORD_REQUIRED") {
    return apiError(ApiErrorCode.ROOM_PASSWORD_REQUIRED, "This room requires a password", 401);
  }
  // Signing in may help here.
  if (reason === "PRIVATE_ROOM") return apiError(ApiErrorCode.UNAUTHENTICATED, "This room is private", 401);
  return apiError(ApiErrorCode.FORBIDDEN, "Access denied", 403);
}

function missingRight(access: GrantedAccess, { needs, isWholeRoom }: Requirements): string | null {
  if (needs === "own" && access.role !== "OWNER") return "Only the room owner can do this";
  if (needs === "write" && access.role === "VIEWER") return "Read-only access";
  const isLimited = access.shareScope === "BRANCH" || access.shareScope === "COMMIT";
  if (isWholeRoom && isLimited) return "The share link covers a part of the room only";
  if (needs === "join" && access.shareScope === "COMMIT") return "The share link covers one commit only";
  return null;
}

export async function accessRoom(
  req: NextRequest, roomIdOrSlug: string, requirements: Requirements,
): Promise<RequestAccess> {
  const userId = getAuthSession(await auth())?.user.id ?? null;
  if ((requirements.needs === "own" || requirements.isSignedIn) && !userId) {
    return { refusal: apiError(ApiErrorCode.UNAUTHENTICATED, "Unauthenticated", 401) };
  }

  const known = await resolveRoomId(roomIdOrSlug);
  if (!known && (await isRoomDeleted(roomIdOrSlug))) return { refusal: refusalFor("ROOM_DELETED") };
  if (!known && !(requirements.mayBeNew && NEW_ROOM_ID.test(roomIdOrSlug))) {
    return { refusal: apiError(ApiErrorCode.ROOM_NOT_FOUND, "Room not found", 404) };
  }
  const roomId = known ?? roomIdOrSlug;

  const access = await resolveAccess(roomId, userId, (name) => req.cookies.get(name)?.value);
  if (!access.allowed) return { refusal: refusalFor(access.reason) };
  const missing = missingRight(access, requirements);
  return missing ? { refusal: apiError(ApiErrorCode.FORBIDDEN, missing, 403) } : { ...access, roomId, userId };
}

/** Whether somebody may work on a branch. */
export function mayUseBranch(access: GrantedAccess, branch: string | null | undefined): boolean {
  return access.allowedBranches === null || (!!branch && access.allowedBranches.includes(branch));
}

/** Send a live message to the others. Guests of a branch reach only those who are on it. */
export function broadcastFrom(
  access: GrantedAccess & { roomId: string }, message: WsMessage, clientId: string,
): void {
  const onlyBranches = access.allowedBranches ? { onlyBranches: access.allowedBranches } : {};
  broadcastToRoom(access.roomId, { ...message, ...onlyBranches }, clientId);
}

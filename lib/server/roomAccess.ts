/**
 * roomAccess – what somebody may do in a room. The same answer for the socket and for every route.
 *
 * Owner, members and, in public rooms, everybody else have the whole room. In a private room a
 * share link gives access to the part it names. What the link allows is read from the database each
 * time, so that a revoked or expired link stops working.
 */
import { checkRoomAccess, findShareLinkForRoom, type ClientRole, type RoomAccessResult } from "../db/roomRepository";
import { hasValidRoomUnlock, ROOM_UNLOCK_COOKIE_NAME } from "./roomPasswordCookie";
import { roleOfGuest, shareLinkIds, SHARE_COOKIE_NAME } from "./shareLinkTokens";

/** The part of a room somebody may see. */
export interface AccessScope {
  /** null: no share link involved, the whole room */
  shareScope: "ROOM" | "BRANCH" | "COMMIT" | null;
  allowedBranches: string[] | null;
  allowedCommitSha: string | null;
}

export interface GrantedAccess extends AccessScope {
  allowed: true;
  role: ClientRole;
  /** The share link the access comes from. */
  linkId: string | null;
  expiresAt: Date | null;
}

export type RoomAccess = GrantedAccess | Extract<RoomAccessResult, { allowed: false }>;

export async function resolveAccess(
  roomId: string,
  userId: string | null,
  cookie: (name: string) => string | undefined,
): Promise<RoomAccess> {
  const hasUnlock = hasValidRoomUnlock(cookie(ROOM_UNLOCK_COOKIE_NAME), roomId);
  const access = await checkRoomAccess(roomId, userId, hasUnlock);
  if (access.allowed) {
    return {
      allowed: true, role: access.role, linkId: null, expiresAt: null,
      shareScope: null, allowedBranches: null, allowedCommitSha: null,
    };
  }
  // A share link does not replace the password of the room.
  if (access.reason === "PASSWORD_REQUIRED") return access;

  const ids = shareLinkIds(cookie(SHARE_COOKIE_NAME));
  const link = ids.length > 0 ? await findShareLinkForRoom(roomId, ids) : null;
  if (!link) return access;
  return {
    allowed: true,
    role: link.scope === "COMMIT" ? "VIEWER" : roleOfGuest(link.permission),
    linkId: link.id,
    expiresAt: link.expiresAt,
    shareScope: link.scope,
    allowedBranches: link.scope === "BRANCH" ? link.branches : null,
    allowedCommitSha: link.scope === "COMMIT" ? link.commitSha : null,
  };
}

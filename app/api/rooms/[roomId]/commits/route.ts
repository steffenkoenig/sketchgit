import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { auth } from "@/lib/auth";
import { getAuthSession } from "@/lib/authTypes";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { immutableHeaders, mutableHeaders } from "@/lib/api/cacheHeaders";
import {
  getRoomPublicFlag,
  getRoomMembership,
  getRoomPasswordHash,
  getCommitPage,
  checkRoomAccess,
  saveCommitWithDelta,
  appendRoomEvent,
  loadRoomSnapshot,
  ensureRoom,
  getBranchHeads,
  getCommitInfo,
  resolveCommitCanvas,
  type SavedCommit,
  resolveRoomId,
} from "@/lib/db/roomRepository";
import { broadcastToRoom } from "@/lib/server/wsRoomBroadcaster";
import { validateCommitMessage } from "@/lib/server/commitValidation";
import { WsCommitSchema } from "@/lib/api/wsSchemas";
import { hasValidRoomUnlock, ROOM_UNLOCK_COOKIE_NAME } from "@/lib/server/roomPasswordCookie";

export const CommitsQuerySchema = z.object({
  cursor: z.string().max(64).optional(),
  take: z.coerce.number().int().min(1).max(100).default(50),
  /** Include full canvas data in each commit (for REST polling fallback). */
  canvas: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

/** Ids the client gives to new rooms. */
const NEW_ROOM_ID = /^[a-zA-Z0-9_-]{1,40}$/;

/** POST body schema – mirrors WsCommitSchema with clientId added. */
export const CommitRequestSchema = WsCommitSchema.extend({
  clientId: z.string().min(1).max(64),
  senderName: z.string().max(100).optional(),
  senderColor: z.string().max(20).optional(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> }
) {
  const { roomId: roomIdOrSlug } = await params;
  const roomId = (await resolveRoomId(roomIdOrSlug)) ?? roomIdOrSlug;
  const url = new URL(req.url);
  const rawQuery = Object.fromEntries(url.searchParams);

  const v = validate(CommitsQuerySchema, rawQuery);
  if (!v.success) return v.response;
  const { cursor, take, canvas } = v.data;

  // Use getRoomPublicFlag to return 404 for non-existent rooms (commits are only
  // available for rooms that already exist — no creation-on-join for GET).
  const room = await getRoomPublicFlag(roomId);
  if (!room) {
    return apiError(ApiErrorCode.ROOM_NOT_FOUND, "Room not found", 404);
  }

  const session = await auth();
  const authSession = getAuthSession(session);

  // P093 — password protection gates read access too (commit history/canvas
  // data), regardless of isPublic, unless the requester is the room owner.
  const passwordMeta = await getRoomPasswordHash(roomId);
  const isOwner = authSession?.user.id != null && authSession.user.id === passwordMeta?.ownerId;
  if (passwordMeta?.passwordHash && !isOwner) {
    const hasUnlock = hasValidRoomUnlock(req.cookies.get(ROOM_UNLOCK_COOKIE_NAME)?.value, roomId);
    if (!hasUnlock) {
      return apiError(ApiErrorCode.ROOM_PASSWORD_REQUIRED, "This room requires a password", 401);
    }
  }

  if (!room.isPublic && !isOwner) {
    if (!authSession) {
      return apiError(ApiErrorCode.UNAUTHENTICATED, "Authentication required", 401);
    }
    const membership = await getRoomMembership(roomId, authSession.user.id);
    if (!membership) {
      return apiError(ApiErrorCode.FORBIDDEN, "Forbidden", 403);
    }
  }

  // ?canvas=true – return full CommitRecord objects (including canvas data)
  // for the REST polling fallback.  Uses loadRoomSnapshot which handles
  // DELTA → SNAPSHOT canvas reconstruction.  Cursor is ignored in this mode;
  // the response is always the `take` most recent commits.
  if (canvas) {
    const snapshot = await loadRoomSnapshot(roomId, { take });
    if (!snapshot) {
      return NextResponse.json({ commits: [], nextCursor: null }, { headers: mutableHeaders() });
    }
    const { branches, HEAD, detached } = snapshot;
    const commits = Object.values(snapshot.commits);
    return NextResponse.json({ commits, branches, HEAD, detached, nextCursor: null }, { headers: mutableHeaders() });
  }

  const [{ commits: page, nextCursor }, branches] = await Promise.all([
    getCommitPage(roomId, take, cursor),
    getBranchHeads(roomId),
  ]);

  // P070 – cursor-addressed pages are immutable; first page must not be cached.
  const cacheHdrs = cursor ? immutableHeaders(cursor) : mutableHeaders();

  return NextResponse.json(
    {
      commits: page.map((c) => ({
        sha: c.sha,
        parent: c.parentSha,
        branch: c.branch,
        message: c.message,
        ts: c.createdAt.getTime(),
        isMerge: c.isMerge,
      })),
      branches,
      nextCursor,
    },
    { headers: cacheHdrs },
  );
}

/**
 * POST /api/rooms/[roomId]/commits
 *
 * Persist a new commit to the database and broadcast it to all connected room
 * members via WebSocket.
 *
 * Body: `{ clientId, senderName?, senderColor?, sha, commit: { branch, message, canvas, ... } }`
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId: roomIdOrSlug } = await params;
  const knownRoomId = await resolveRoomId(roomIdOrSlug);
  if (!knownRoomId && !NEW_ROOM_ID.test(roomIdOrSlug)) {
    return apiError(ApiErrorCode.ROOM_NOT_FOUND, "Room not found", 404);
  }
  const roomId = knownRoomId ?? roomIdOrSlug;

  const body: unknown = await req.json().catch(() => null);
  if (body === null) {
    return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  }

  const v = validate(CommitRequestSchema, body);
  if (!v.success) return v.response;

  const { clientId, senderName, senderColor, sha, commit } = v.data;

  // Access control
  const session = await auth();
  const authSession = getAuthSession(session);
  const hasPasswordUnlock = hasValidRoomUnlock(req.cookies.get(ROOM_UNLOCK_COOKIE_NAME)?.value, roomId);
  const access = await checkRoomAccess(roomId, authSession?.user.id ?? null, hasPasswordUnlock);
  if (!access.allowed) {
    if (access.reason === "PASSWORD_REQUIRED") {
      return apiError(ApiErrorCode.ROOM_PASSWORD_REQUIRED, "This room requires a password", 401);
    }
    return apiError(ApiErrorCode.FORBIDDEN, "Access denied", 403);
  }
  if (access.role === "VIEWER") {
    return apiError(ApiErrorCode.FORBIDDEN, "Read-only access", 403);
  }

  // Validate the commit payload (P057)
  const isValid = validateCommitMessage(sha, commit, (msg) => console.error("[commits/route] validation:", msg));
  if (!isValid) {
    return apiError(ApiErrorCode.VALIDATION_ERROR, "Invalid commit payload", 422);
  }

  // Persist to DB with delta compression (P033)
  let saved: SavedCommit;
  try {
    // Without a WebSocket server nobody has created the room when the first commit arrives.
    await ensureRoom(roomId, authSession?.user.id ?? null);
    saved = await saveCommitWithDelta(
      roomId,
      {
        sha,
        parent: commit.parent ?? null,
        parents: commit.parents ?? [],
        branch: commit.branch,
        message: commit.message,
        canvas: commit.canvas,
        ts: Date.now(),
        isMerge: commit.isMerge ?? false,
      },
      authSession?.user.id ?? null,
    );
  } catch (err) {
    console.error("[commits POST] saveCommitWithDelta failed", err);
    return apiError(ApiErrorCode.INTERNAL_ERROR, "Failed to save commit", 500);
  }

  // P074 – append COMMIT event to activity log (non-blocking)
  void appendRoomEvent(roomId, "COMMIT", authSession?.user.id ?? null, {
    sha,
    branch: commit.branch,
    message: commit.message,
  }).catch(() => {});

  // Broadcast to other room members via WebSocket. This also makes server.ts
  // drop its cached snapshot of the room (P030).
  broadcastToRoom(
    roomId,
    {
      type: "commit",
      sha,
      commit,
      senderId: clientId,
      senderName: senderName ?? "User",
      senderColor: senderColor ?? "#7c6eff",
      roomId,
    },
    clientId,
  );

  // Somebody else has moved the branch on in the meantime. The commit is saved, and the client combines both.
  const branchHead = saved.branchHead === sha ? undefined : await loadCommit(roomId, saved.branchHead);
  return NextResponse.json({ sha, branchHead }, { status: 201 });
}

async function loadCommit(roomId: string, sha: string) {
  const [info, canvas] = await Promise.all([getCommitInfo(roomId, sha), resolveCommitCanvas(sha, roomId)]);
  return info && canvas ? { ...info, canvas: JSON.stringify(canvas) } : undefined;
}

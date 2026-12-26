import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { mutableHeaders } from "@/lib/api/cacheHeaders";
import {
  getCommitPage,
  saveCommitWithDelta,
  appendRoomEvent,
  loadRoomSnapshot,
  ensureRoom,
  getBranchHeads,
  getCommitInfo,
  resolveCommitCanvas,
  type SavedCommit,
} from "@/lib/db/roomRepository";
import { broadcastToRoom } from "@/lib/server/wsRoomBroadcaster";
import { validateCommitMessage } from "@/lib/server/commitValidation";
import { WsCommitSchema } from "@/lib/api/wsSchemas";
import { getVisibleShas } from "@/lib/db/visibleCommits";
import { scopeSnapshot } from "@/lib/server/wsScope";
import { accessRoom, mayUseBranch } from "@/lib/server/requestAccess";

export const CommitsQuerySchema = z.object({
  cursor: z.string().max(64).optional(),
  take: z.coerce.number().int().min(1).max(100).default(50),
  /** Include full canvas data in each commit (for REST polling fallback). */
  canvas: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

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
  const v = validate(CommitsQuerySchema, Object.fromEntries(req.nextUrl.searchParams));
  if (!v.success) return v.response;
  const { cursor, take, canvas } = v.data;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "read" });
  if (access.refusal) return access.refusal;
  const { roomId } = access;
  const shas = await getVisibleShas(roomId, access);

  // ?canvas=true – return full CommitRecord objects (including canvas data)
  // for the REST polling fallback.  Uses loadRoomSnapshot which handles
  // DELTA → SNAPSHOT canvas reconstruction.  Cursor is ignored in this mode;
  // the response is always the `take` most recent commits.
  if (canvas) {
    const snapshot = await loadRoomSnapshot(roomId, { take, shas });
    if (!snapshot) {
      return NextResponse.json({ commits: [], nextCursor: null }, { headers: mutableHeaders() });
    }
    const { branches, HEAD, detached, commits: visible } = scopeSnapshot(access, snapshot);
    const commits = Object.values(visible);
    return NextResponse.json({ commits, branches, HEAD, detached, nextCursor: null }, { headers: mutableHeaders() });
  }

  const [{ commits: page, nextCursor }, heads] = await Promise.all([
    getCommitPage(roomId, take, cursor, shas),
    getBranchHeads(roomId),
  ]);

  const branches = Object.fromEntries(
    Object.entries(heads).filter(([name]) => access.shareScope !== "COMMIT" && mayUseBranch(access, name)),
  );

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
    { headers: mutableHeaders() },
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
  const body: unknown = await req.json().catch(() => null);
  if (body === null) {
    return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  }

  const v = validate(CommitRequestSchema, body);
  if (!v.success) return v.response;

  const { clientId, senderName, senderColor, sha, commit } = v.data;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "write", mayBeNew: true });
  if (access.refusal) return access.refusal;
  const { roomId, userId } = access;
  if (!(await mayAddCommit(access, commit))) {
    return apiError(ApiErrorCode.FORBIDDEN, "The share link does not cover this branch", 403);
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
    await ensureRoom(roomId, userId);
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
      userId,
    );
  } catch (err) {
    console.error("[commits POST] saveCommitWithDelta failed", err);
    return apiError(ApiErrorCode.INTERNAL_ERROR, "Failed to save commit", 500);
  }

  // P074 – append COMMIT event to activity log (non-blocking)
  void appendRoomEvent(roomId, "COMMIT", userId, {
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

/** Guests of a branch add commits to it, made from commits they can see. */
async function mayAddCommit(
  access: Parameters<typeof mayUseBranch>[0] & { roomId: string },
  { branch, parent, parents }: { branch: string; parent?: string | null; parents?: string[] },
): Promise<boolean> {
  if (!access.allowedBranches) return true;
  if (!mayUseBranch(access, branch)) return false;
  const shas = await getVisibleShas(access.roomId, access);
  return [...(parent ? [parent] : []), ...(parents ?? [])].every((sha) => shas?.has(sha));
}

async function loadCommit(roomId: string, sha: string) {
  const [info, canvas] = await Promise.all([getCommitInfo(roomId, sha), resolveCommitCanvas(sha, roomId)]);
  return info && canvas ? { ...info, canvas: JSON.stringify(canvas) } : undefined;
}

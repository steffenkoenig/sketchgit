/**
 * roomRepository – server-side data access for rooms, commits, and branches.
 * All functions are async and interact with PostgreSQL via the Prisma client.
 */
// P088 – prismaRead routes to the read replica when DATABASE_URL_REPLICA is
// set (falls back to the primary otherwise); prismaWrite always targets the
// primary. See the per-function routing decisions below.
import { prismaRead, prismaWrite } from "@/lib/db/prisma";
import { LRUCache } from "lru-cache";
import { Prisma, CommitStorageType, MemberRole, RoomEventType, ShareScope, SharePermission, DigestFrequency } from "@prisma/client";
import { computeCanvasDelta, replayCanvasDelta, type CanvasDelta } from "../sketchgit/git/canvasDelta";
import { migrateCanvasJson } from "../sketchgit/git/canvasSchemaMigrations";
import { SchemaVersionTooNewError } from "../sketchgit/git/canvasSchemaVersion";
import { saveCommitHistogram } from "../server/metrics";

export type { RoomEventType, ShareScope, SharePermission };

// ─── Types (mirror the client-side git model) ─────────────────────────────────

export interface CommitRecord {
  sha: string;
  parent: string | null;
  parents: string[];
  message: string;
  ts: number;
  canvas: string;
  branch: string;
  isMerge: boolean;
}

export interface RoomSnapshot {
  commits: Record<string, CommitRecord>;
  branches: Record<string, string>;
  HEAD: string;
  detached: string | null;
}

// ─── Room management ──────────────────────────────────────────────────────────

/**
 * Ensure a room record exists in the database.
 * Creates it on first access; safe to call on every join.
 */
export async function ensureRoom(
  roomId: string,
  ownerId?: string | null
): Promise<void> {
  await prismaWrite.room.upsert({
    where: { id: roomId },
    create: { id: roomId, ownerId: ownerId ?? null },
    update: {},
  });
  // An earlier lookup may have remembered that there is no such room.
  if (resolveRoomIdCache.get(roomId) === "") resolveRoomIdCache.delete(roomId);
}

// ─── Commit persistence ───────────────────────────────────────────────────────

/**
 * Persist a single commit and update the corresponding branch pointer and room
 * HEAD state. All three writes happen in a single transaction.
 */
export async function saveCommit(
  roomId: string,
  commit: CommitRecord,
  userId?: string | null
): Promise<void> {
  const start = performance.now();
  try {
    await saveCommitTransaction(roomId, commit, userId);
  } finally {
    saveCommitHistogram.record(performance.now() - start, { storage: "snapshot" });
  }
}

async function saveCommitTransaction(
  roomId: string,
  commit: CommitRecord,
  userId?: string | null
): Promise<void> {
  await prismaWrite.$transaction([
    prismaWrite.commit.upsert({
      where: { sha: commit.sha },
      create: {
        sha: commit.sha,
        roomId,
        parentSha: commit.parent ?? null,
        parents: commit.parents,
        branch: commit.branch,
        message: commit.message,
        // P085 – migrateCanvasJson() parses and upgrades to the current
        // schema version (or throws SchemaVersionTooNewError for a payload
        // newer than this server understands).
        canvasJson: (() => {
          try {
            return migrateCanvasJson(commit.canvas) as object;
          } catch (err) {
            if (err instanceof SchemaVersionTooNewError) throw err;
            throw new Error(`Invalid canvas JSON for commit ${commit.sha}`, { cause: err });
          }
        })(),
        isMerge: commit.isMerge,
        authorId: userId ?? null,
      },
      update: {},
    }),
    prismaWrite.branch.upsert({
      where: { roomId_name: { roomId, name: commit.branch } },
      create: { roomId, name: commit.branch, headSha: commit.sha },
      update: { headSha: commit.sha },
    }),
    prismaWrite.roomState.upsert({
      where: { roomId },
      create: {
        roomId,
        headSha: commit.sha,
        headBranch: commit.branch,
        isDetached: false,
      },
      update: { headSha: commit.sha, headBranch: commit.branch },
    }),
    prismaWrite.room.update({ where: { id: roomId }, data: { updatedAt: new Date() } }),
  ]);
}

/**
 * P033 – Persist a commit with optional delta compression.
 *
 * When a parent commit exists and is stored as a SNAPSHOT, the canvas diff is
 * computed and stored as a DELTA if it is smaller than 90 % of the full canvas.
 * Falls back to SNAPSHOT storage on any error.
 *
 * This is the preferred function for the REST commit endpoint where the full
 * commit payload (including canvas string) is available.
 */
export async function saveCommitWithDelta(
  roomId: string,
  commit: CommitRecord,
  userId?: string | null,
): Promise<SavedCommit> {
  const start = performance.now();
  let storage: "snapshot" | "delta" = "snapshot";
  try {
    const saved = await saveCommitWithDeltaTransaction(roomId, commit, userId);
    storage = saved.storage;
    return { branchHead: saved.branchHead };
  } finally {
    saveCommitHistogram.record(performance.now() - start, { storage });
  }
}

async function saveCommitWithDeltaTransaction(
  roomId: string,
  commit: CommitRecord,
  userId?: string | null,
): Promise<SavedCommit & { storage: "snapshot" | "delta" }> {
  // P085 – migrateCanvasJson() parses and upgrades to the current schema
  // version (or throws SchemaVersionTooNewError for a payload newer than
  // this server understands). The re-stringified, migrated form is used
  // consistently below so the delta diff and any SNAPSHOT fallback both
  // operate on the same (current-version) envelope.
  let canvasObj: object;
  try {
    canvasObj = migrateCanvasJson(commit.canvas) as object;
  } catch (err) {
    if (err instanceof SchemaVersionTooNewError) throw err;
    throw new Error(`Invalid canvas JSON for commit ${commit.sha}`, { cause: err });
  }
  const migratedCanvasStr = JSON.stringify(canvasObj);

  let storageType: CommitStorageType = CommitStorageType.SNAPSHOT;
  let canvasToStore: object = canvasObj;

  if (commit.parent) {
    try {
      const parentCommit = await prismaWrite.commit.findUnique({ where: { sha: commit.parent } });
      if (parentCommit && parentCommit.storageType === CommitStorageType.SNAPSHOT) {
        const parentCanvas = JSON.stringify(parentCommit.canvasJson);
        const delta = computeCanvasDelta(parentCanvas, migratedCanvasStr);
        const deltaStr = JSON.stringify(delta);
        if (deltaStr.length < migratedCanvasStr.length * 0.9) {
          canvasToStore = delta as unknown as object;
          storageType = CommitStorageType.DELTA;
        }
      }
    } catch {
      // Fall back to SNAPSHOT on any error
    }
  }

  await prismaWrite.commit.upsert({
    where: { sha: commit.sha },
    create: {
      sha: commit.sha,
      roomId,
      parentSha: commit.parent ?? null,
      parents: commit.parents,
      branch: commit.branch,
      message: commit.message,
      canvasJson: canvasToStore,
      isMerge: commit.isMerge,
      storageType,
      authorId: userId ?? null,
    },
    update: {},
  });
  const branchHead = await advanceBranch(roomId, commit);
  if (branchHead === commit.sha) await showInRoom(roomId, commit.branch, commit.sha);
  await touchRoom(roomId);

  return { storage: storageType === CommitStorageType.DELTA ? "delta" : "snapshot", branchHead };
}

/** What became of a commit: it is saved, and `branchHead` says which commit its branch shows now. */
export interface SavedCommit {
  /** Another sha than the commit's own when somebody else had already moved the branch on. */
  branchHead: string;
}

/**
 * Move the branch to the commit, but only from a commit it builds on. The database decides in one
 * statement, so of two people who commit at the same time exactly one moves the branch.
 */
async function advanceBranch(roomId: string, commit: CommitRecord): Promise<string> {
  const { sha: headSha, branch: name } = commit;
  await prismaWrite.branch.createMany({ data: [{ roomId, name, headSha }], skipDuplicates: true });
  const buildsOn = [...commit.parents, ...(commit.parent ? [commit.parent] : [])];
  await prismaWrite.branch.updateMany({ where: { roomId, name, headSha: { in: buildsOn } }, data: { headSha } });
  const branch = await prismaWrite.branch.findUnique({
    where: { roomId_name: { roomId, name } },
    select: { headSha: true },
  });
  return branch?.headSha ?? headSha;
}

/**
 * Record that somebody did something in the room. Writing commits, branches or comments does not
 * change the room's own row, and the cleanup and "My Drawings" go by its `updatedAt`.
 */
export async function touchRoom(roomId: string): Promise<void> {
  await prismaWrite.room.update({ where: { id: roomId }, data: { updatedAt: new Date() } });
}

/** Remember what somebody who opens the room sees first. */
async function showInRoom(roomId: string, headBranch: string, headSha: string): Promise<void> {
  await prismaWrite.roomState.upsert({
    where: { roomId },
    create: { roomId, headSha, headBranch, isDetached: false },
    update: { headSha, headBranch },
  });
}

/**
 * Point a branch to an earlier commit of the same room.
 * @returns false when the room has no such commit or branch
 */
export async function rollbackBranch(roomId: string, name: string, headSha: string): Promise<boolean> {
  const commit = await prismaWrite.commit.findFirst({ where: { sha: headSha, roomId }, select: { sha: true } });
  if (!commit) return false;
  const { count } = await prismaWrite.branch.updateMany({ where: { roomId, name }, data: { headSha } });
  if (count === 0) return false;
  await showInRoom(roomId, name, headSha);
  await touchRoom(roomId);
  return true;
}

/** Cannot be deleted. A room whose first commit was made on another branch has no main branch yet. */
const MAIN_BRANCH = "main";

/**
 * Delete a branch. Its commits stay, so a new branch can be created from any of them.
 * @returns false when the room has no such branch, or it is the main or the only branch
 */
export async function deleteBranch(roomId: string, name: string): Promise<boolean> {
  if (name === MAIN_BRANCH) return false;
  const others = await prismaWrite.branch.findMany({ where: { roomId, name: { not: name } } });
  const next = others.find((branch) => branch.name === MAIN_BRANCH) ?? others[0];
  if (!next) return false;
  const [{ count }] = await prismaWrite.$transaction([
    prismaWrite.branch.deleteMany({ where: { roomId, name } }),
    // Whoever opens the room next must not start on a branch that is gone.
    prismaWrite.roomState.updateMany({
      where: { roomId, headBranch: name },
      data: { headBranch: next.name, headSha: next.headSha },
    }),
  ]);
  if (count > 0) await touchRoom(roomId);
  return count > 0;
}

/** A commit without its drawing, or null when the room has no such commit. */
export async function getCommitInfo(roomId: string, sha: string): Promise<Omit<CommitRecord, "canvas"> | null> {
  const row = await prismaWrite.commit.findFirst({
    where: { sha, roomId },
    select: { parentSha: true, parents: true, branch: true, message: true, createdAt: true, isMerge: true },
  });
  if (!row) return null;
  const { parentSha: parent, createdAt, ...info } = row;
  return { sha, parent, ts: createdAt.getTime(), ...info };
}

/** The commit every branch of a room points to. */
export async function getBranchHeads(roomId: string): Promise<Record<string, string>> {
  const branches = await prismaRead.branch.findMany({ where: { roomId }, select: { name: true, headSha: true } });
  return Object.fromEntries(branches.map(({ name, headSha }) => [name, headSha]));
}

// ─── Full-state load ──────────────────────────────────────────────────────────

export const COMMIT_PAGE_SIZE = 100;

const onlyShas = (shas: Set<string> | null | undefined) => (shas ? { sha: { in: [...shas] } } : {});

/**
 * Load the complete room state from the database. Returns null if the room
 * has no persisted commits yet (i.e. a brand-new room).
 *
 * Accepts optional cursor-based pagination: pass `cursor` (a commit SHA) to
 * start after that commit, and `take` to limit the page size (default 100).
 * `shas` limits the result to these commits.
 */
export async function loadRoomSnapshot(
  roomId: string,
  options?: { cursor?: string; take?: number; shas?: Set<string> | null }
): Promise<RoomSnapshot | null> {
  const take = options?.take ?? COMMIT_PAGE_SIZE;
  const [commits, branches, state] = await Promise.all([
    prismaRead.commit.findMany({
      where: { roomId, ...onlyShas(options?.shas) },
      orderBy: { createdAt: "desc" },
      take,
      ...(options?.cursor ? { cursor: { sha: options.cursor }, skip: 1 } : {}),
    }),
    prismaRead.branch.findMany({ where: { roomId } }),
    prismaRead.roomState.findUnique({ where: { roomId } }),
  ]);

  if (commits.length === 0) return null;

  // Restore chronological (oldest-first) order for client replay.
  commits.reverse();

  // Build the set of SHAs present in this page so we can detect missing parents.
  const pageShAs = new Set(commits.map((c) => c.sha));

  // P033: reconstruct DELTA commits by replaying against parent canvas.
  // When a DELTA's parent is outside the page, fetch the ancestor chain from the
  // database so reconstruction is always correct regardless of page boundaries.
  const canvasCache = new Map<string, string>();

  // Batch-resolve all missing parents before the loop to avoid N+1 queries.
  const missingParents = new Set<string>();
  for (const c of commits) {
    if (c.storageType === CommitStorageType.DELTA && c.parentSha && !pageShAs.has(c.parentSha)) {
      missingParents.add(c.parentSha);
    }
  }

  if (missingParents.size > 0) {
    const missingArray = Array.from(missingParents);
    type CommitRow = {
      sha: string;
      parentSha: string | null;
      canvasJson: Prisma.JsonValue;
      storageType: CommitStorageType;
      depth: number;
    };
    const maxDepth = 10000;
    const rows = await prismaRead.$queryRaw<CommitRow[]>`
      WITH RECURSIVE commit_chain AS (
        SELECT sha, "parentSha", "canvasJson", "storageType", 1 as depth
        FROM "Commit"
        WHERE "roomId" = ${roomId} AND sha IN (${Prisma.join(missingArray)})

        UNION ALL

        SELECT c.sha, c."parentSha", c."canvasJson", c."storageType", cc.depth + 1
        FROM "Commit" c
        INNER JOIN commit_chain cc ON c.sha = cc."parentSha"
        WHERE c."roomId" = ${roomId} AND cc."storageType" != 'SNAPSHOT' AND cc.depth < ${maxDepth}
      )
      SELECT sha, "parentSha", "canvasJson", "storageType", depth FROM commit_chain ORDER BY depth DESC;
    `;

    if (rows && rows.length > 0) {
      for (const c of rows) {
        if (canvasCache.has(c.sha)) continue;
        let canvasStr: string;
        if (c.storageType === CommitStorageType.SNAPSHOT || !c.parentSha) {
          try { canvasStr = JSON.stringify(c.canvasJson); }
          catch { canvasStr = '{"objects":[]}'; }
        } else {
          const parentCanvas = canvasCache.get(c.parentSha) ?? '{"objects":[]}';
          try {
            canvasStr = replayCanvasDelta(parentCanvas, c.canvasJson as unknown as CanvasDelta);
          } catch {
            try { canvasStr = JSON.stringify(c.canvasJson); }
            catch { canvasStr = '{"objects":[]}'; }
          }
        }
        canvasCache.set(c.sha, canvasStr);
      }
    }
  }

  const commitsMap: Record<string, CommitRecord> = {};
  let lastYieldTime = Date.now();
  for (const c of commits) {
    if (Date.now() - lastYieldTime > 5) {
      await new Promise((r) => setImmediate(r));
      lastYieldTime = Date.now();
    }
    let canvasStr: string;
    if (c.storageType === CommitStorageType.SNAPSHOT || !c.parentSha) {
      try { canvasStr = JSON.stringify(c.canvasJson); }
      catch { canvasStr = '{"objects":[]}'; }
    } else if (pageShAs.has(c.parentSha) && canvasCache.has(c.parentSha)) {
      // Fast path: parent is already in the cache (within this page).
      const parentCanvas = canvasCache.get(c.parentSha)!;
      try {
        canvasStr = replayCanvasDelta(parentCanvas, c.canvasJson as unknown as CanvasDelta);
      } catch {
        try { canvasStr = JSON.stringify(c.canvasJson); }
        catch { canvasStr = '{"objects":[]}'; }
      }
    } else {
      // Parent is outside this page, but it was pre-fetched in the batch above.
      const parentCanvas = canvasCache.get(c.parentSha) ?? '{"objects":[]}';
      try {
        canvasStr = replayCanvasDelta(parentCanvas, c.canvasJson as unknown as CanvasDelta);
      } catch {
        try { canvasStr = JSON.stringify(c.canvasJson); }
        catch { canvasStr = '{"objects":[]}'; }
      }
    }
    canvasCache.set(c.sha, canvasStr);
    commitsMap[c.sha] = {
      sha: c.sha,
      parent: c.parentSha,
      parents: c.parents as string[],
      message: c.message,
      ts: c.createdAt.getTime(),
      canvas: canvasStr,
      branch: c.branch,
      isMerge: c.isMerge,
    };
  }

  const branchesMap: Record<string, string> = {};
  for (const b of branches) {
    branchesMap[b.name] = b.headSha;
  }

  return {
    commits: commitsMap,
    branches: branchesMap,
    HEAD: state?.headBranch ?? "main",
    detached: state?.isDetached && state.headSha ? state.headSha : null,
  };
}

// ─── User's room collection ───────────────────────────────────────────────────

export interface RoomSummary {
  id: string;
  slug: string | null;
  /** Null when the drawing has no name, or one that is behind a password this list does not ask for. */
  name: string | null;
  /** How many people have the drawing in their list. */
  memberCount: number;
  /** The one who made the drawing cannot leave it. */
  isCreator: boolean;
  isPublic: boolean;
  createdAt: Date;
  updatedAt: Date;
  commitCount: number;
  role: "OWNER" | "EDITOR" | "COMMITTER" | "VIEWER";
}

const ROOM_ACTIVITY = {
  _count: { select: { commits: true, memberships: true } },
  commits: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
} satisfies Prisma.RoomInclude;

/** Older commits did not change their room's `updatedAt`, so the newest one counts too. */
function lastActivity(room: { updatedAt: Date; commits?: { createdAt: Date }[] }): Date {
  const committed = room.commits?.[0]?.createdAt;
  return committed && committed > room.updatedAt ? committed : room.updatedAt;
}

function summary(room: Prisma.RoomGetPayload<{ include: typeof ROOM_ACTIVITY }>, userId: string) {
  return {
    id: room.id,
    slug: room.slug,
    name: visibleName(room, userId),
    isCreator: room.ownerId === userId,
    isPublic: room.isPublic,
    createdAt: room.createdAt,
    updatedAt: lastActivity(room),
    commitCount: room._count.commits,
  };
}

/** Behind a password only the one who made the room sees its name without entering it. */
function visibleName(room: { name: string | null; passwordHash: string | null; ownerId: string | null }, userId: string) {
  return room.passwordHash && room.ownerId !== userId ? null : room.name;
}

/**
 * Return all rooms accessible to a given user (owned + membership).
 */
export async function getUserRooms(userId: string): Promise<RoomSummary[]> {
  const [memberships, ownedRooms] = await Promise.all([
    prismaRead.roomMembership.findMany({
      where: { userId },
      include: {
        room: {
          include: ROOM_ACTIVITY,
        },
      },
    }),
    prismaRead.room.findMany({
      where: { ownerId: userId, memberships: { none: { userId } } },
      include: ROOM_ACTIVITY,
    }),
  ]);

  return [
    ...memberships.map((m) => ({
      ...summary(m.room, userId),
      memberCount: m.room._count.memberships + (m.room.ownerId && m.room.ownerId !== userId ? 1 : 0),
      role: m.room.ownerId === userId ? ("OWNER" as const) : m.role,
    })),
    // Rooms the person owns without being a member: they come on top of the members.
    ...ownedRooms.map((r) => ({
      ...summary(r, userId),
      memberCount: r._count.memberships + 1,
      role: "OWNER" as const,
    })),
  ].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

// ─── Cleanup ──────────────────────────────────────────────────────────────────

/**
 * Delete rooms without activity for `days` days: rooms nobody ever committed anything to (and
 * without comments), and rooms of people who were not signed in (no owner and no members).
 * Drawings of signed-in people are kept until they are deleted by them.
 * Cascades to commits, branches, memberships, comments and room state.
 *
 * Rooms with IDs in `excludeRoomIds` are skipped (e.g. currently active rooms).
 * Also prunes RoomEvent rows older than `eventRetentionDays` (P074).
 */
export async function pruneInactiveRooms(
  days = 30,
  excludeRoomIds: string[] = [],
  eventRetentionDays = 90,
): Promise<number> {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const eventCutoff = new Date(Date.now() - eventRetentionDays * 24 * 60 * 60 * 1000);

  // P074 – delete stale activity-log rows first (no cascade needed; just old events)
  await prismaWrite.roomEvent.deleteMany({ where: { createdAt: { lt: eventCutoff } } });

  const result = await prismaWrite.room.deleteMany({
    where: {
      updatedAt: { lt: cutoff },
      // Covers rooms committed to before commits changed `updatedAt`.
      commits: { none: { createdAt: { gte: cutoff } } },
      OR: [
        { commits: { none: {} }, comments: { none: {} } },
        { ownerId: null, memberships: { none: {} } },
      ],
      ...(excludeRoomIds.length > 0 ? { id: { notIn: excludeRoomIds } } : {}),
    },
  });
  return result.count;
}

// ─── Activity feed (P074) ─────────────────────────────────────────────────────

/**
 * Append a single event to the room activity log.
 * Non-blocking: callers should `void` this where latency matters.
 */
export async function appendRoomEvent(
  roomId: string,
  eventType: RoomEventType,
  actorId: string | null,
  payload: Record<string, unknown>,
): Promise<void> {
  await prismaWrite.roomEvent.create({ data: { roomId, eventType, actorId, payload: payload as Prisma.InputJsonObject } });
}

/**
 * Return the most recent `take` events for a room, ordered newest-first.
 * Supports cursor-based pagination via `cursor` (a `createdAt` ISO string).
 */
export async function getRoomEvents(
  roomId: string,
  take = 100,
  cursor?: string,
  { withRoleChanges = false } = {},
): Promise<Array<{
  id: string;
  eventType: RoomEventType;
  actorId: string | null;
  actor?: { name: string | null } | null;
  payload: unknown;
  createdAt: Date;
}>> {
  return prismaRead.roomEvent.findMany({
    where: {
      roomId,
      ...(withRoleChanges ? {} : { eventType: { not: "ROLE_CHANGE" as const } }),
      ...(cursor ? { createdAt: { lt: new Date(cursor) } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(take, 100),
    select: { id: true, eventType: true, actorId: true, actor: { select: { name: true } }, payload: true, createdAt: true },
  });
}

/**
 * P094 – Returns events for a room created after `since`, oldest-first (the
 * natural chronological read order for a digest email), capped at 200 to
 * bound a single digest's size for a very high-activity room.
 */
export async function getRoomEventsSince(
  roomId: string,
  since: Date,
): Promise<Array<{
  id: string;
  eventType: RoomEventType;
  actorId: string | null;
  payload: unknown;
  createdAt: Date;
}>> {
  return prismaRead.roomEvent.findMany({
    where: { roomId, createdAt: { gt: since } },
    orderBy: { createdAt: "asc" },
    take: 200,
    select: { id: true, eventType: true, actorId: true, payload: true, createdAt: true },
  });
}

/**
 * P094 – Batched variant of getRoomEventsSince to avoid N+1 queries.
 * Returns events for an array of rooms created after `since`, oldest-first,
 * capped at 200 per room.
 */
export async function getRoomEventsSinceBatch(
  roomIds: string[],
  since: Date,
): Promise<Array<{
  id: string;
  roomId: string;
  eventType: RoomEventType;
  actorId: string | null;
  payload: unknown;
  createdAt: Date;
}>> {
  if (roomIds.length === 0) return [];

  return prismaRead.$queryRaw`
    WITH RankedEvents AS (
      SELECT id, "roomId", "eventType", "actorId", "payload", "createdAt",
             ROW_NUMBER() OVER(PARTITION BY "roomId" ORDER BY "createdAt" ASC) as rn
      FROM "RoomEvent"
      WHERE "roomId" IN (${Prisma.join(roomIds)})
        AND "createdAt" > ${since}
    )
    SELECT id, "roomId", "eventType", "actorId", "payload", "createdAt"
    FROM RankedEvents
    WHERE rn <= 200
    ORDER BY "createdAt" ASC;
  `;
}

// ─── Access control ───────────────────────────────────────────────────────────

/** Role type used in WebSocket access control checks. */
export type ClientRole = MemberRole | "ANONYMOUS";

export type RoomAccessResult =
  | { allowed: true; role: ClientRole }
  | { allowed: false; reason: "ROOM_NOT_FOUND" | "PRIVATE_ROOM" | "NOT_A_MEMBER" | "ROOM_DELETED" | "PASSWORD_REQUIRED" };

/**
 * Determine whether a user is allowed to connect to a room via WebSocket
 * (or, via the REST-route call sites, an HTTP request).
 *
 * Rules:
 * - Room does not exist yet → allowed as ANONYMOUS (creation-on-join semantics).
 * - P093 — a room with a password set requires `hasPasswordUnlock` (the
 *   caller has already verified the room-unlock cookie / a just-submitted
 *   password) UNLESS the requester is the room owner. This check runs
 *   BEFORE the public/private logic below and applies regardless of
 *   isPublic — a password-protected public room still requires the
 *   password; the proposal is explicit that this holds "regardless of
 *   whether they have the room's URL".
 * - The room's creator (Room.ownerId) is always its OWNER, whatever a
 *   membership record says. Rooms created anonymously, or whose creator deleted
 *   the account, have no ownerId; only OWNER memberships count there.
 * - Room is public → any user (including anonymous) is allowed.
 * - Room is private + unauthenticated user → denied with reason PRIVATE_ROOM.
 * - Room is private + authenticated user → allowed only if a membership record
 *   exists; otherwise denied with reason NOT_A_MEMBER.
 */
export async function checkRoomAccess(
  roomId: string,
  userId: string | null,
  hasPasswordUnlock = false,
): Promise<RoomAccessResult> {
  // Asked of the primary: a replica may not know yet that somebody has lost access.
  const room = await prismaWrite.room.findUnique({
    where: { id: roomId },
    select: { isPublic: true, passwordHash: true, ownerId: true },
  });

  // Room does not exist → creation-on-join, unless it has been deleted.
  // Give EDITOR so the creator can immediately draw/commit.
  if (!room) {
    return (await isRoomDeleted(roomId)) ? { allowed: false, reason: "ROOM_DELETED" } : { allowed: true, role: "EDITOR" };
  }

  const isOwner = userId !== null && userId === room.ownerId;
  if (room.passwordHash && !isOwner && !hasPasswordUnlock) {
    return { allowed: false, reason: "PASSWORD_REQUIRED" };
  }
  if (isOwner) return { allowed: true, role: "OWNER" };

  if (room.isPublic) {
    if (!userId) {
      // Anonymous users get full editor access in public rooms (anonymous-first UX).
      return { allowed: true, role: "EDITOR" };
    }
    // Resolve the authenticated user's role (if they have a membership)
    const membership = await prismaWrite.roomMembership.findUnique({
      where: { roomId_userId: { roomId, userId } },
      select: { role: true },
    });
    // Non-members in public rooms get EDITOR role; explicit memberships are honoured.
    return { allowed: true, role: membership?.role ?? "EDITOR" };
  }

  // Private room
  if (!userId) return { allowed: false, reason: "PRIVATE_ROOM" };

  const membership = await prismaWrite.roomMembership.findUnique({
    where: { roomId_userId: { roomId, userId } },
    select: { role: true },
  });

  if (!membership) return { allowed: false, reason: "NOT_A_MEMBER" };
  return { allowed: true, role: membership.role };
}

// ─── P049: Slug resolution ────────────────────────────────────────────────────

/**
 * Resolve a room identifier that may be either a room ID or a slug.
 * Returns the canonical room ID, or null if no room matches.
 */

/** A room that does not exist yet may be created at any moment, possibly by another process. */
const NOT_FOUND_TTL_MS = 5_000;

const resolveRoomIdCache = new LRUCache<string, string>({
  max: 1000,
  ttl: 1000 * 60 * 5, // 5 minutes
});

/** Whether there was a room with this id or slug that its owner has deleted. */
export async function isRoomDeleted(idOrSlug: string): Promise<boolean> {
  const row = await prismaWrite.deletedRoom.findUnique({ where: { id: idOrSlug }, select: { id: true } });
  return !!row;
}

/** Drop what `resolveRoomId` remembers about these ids and slugs. */
export function forgetResolvedRooms(...idsOrSlugs: string[]): void {
  for (const key of idsOrSlugs) resolveRoomIdCache.delete(key);
}

export async function resolveRoomId(idOrSlug: string): Promise<string | null> {
  if (!idOrSlug) return null;

  const cached = resolveRoomIdCache.get(idOrSlug);
  if (cached !== undefined) {
    return cached === "" ? null : cached;
  }

  const room = await prismaRead.room.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    select: { id: true },
  });

  const result = room?.id ?? null;
  resolveRoomIdCache.set(idOrSlug, result ?? "", result ? undefined : { ttl: NOT_FOUND_TTL_MS });
  return result;
}

// ─── Room lookup helpers (BUG-001) ────────────────────────────────────────────

/** Who can open the room, and whether there is somebody who may change that. */
export async function getRoomSettings(
  roomId: string,
): Promise<{ name: string | null; isPublic: boolean; hasOwner: boolean }> {
  const room = await prismaWrite.room.findUnique({
    where: { id: roomId },
    select: { name: true, isPublic: true, ownerId: true, _count: { select: { memberships: { where: { role: "OWNER" } } } } },
  });
  return { name: room?.name ?? null, isPublic: room?.isPublic ?? true, hasOwner: !!room && (room.ownerId !== null || room._count.memberships > 0) };
}

/** Open a room to everyone who has the address, or only to members and people with a share link. */
export async function setRoomVisibility(roomId: string, isPublic: boolean): Promise<boolean> {
  const { count } = await prismaWrite.room.updateMany({ where: { id: roomId, isPublic: !isPublic }, data: { isPublic } });
  return count > 0;
}

/**
 * Update the slug of a room and return the updated id + slug.
 * Throws the raw Prisma error on constraint violations (callers handle P2002).
 */
export async function updateRoomSlug(
  roomId: string,
  slug: string | null,
): Promise<{ id: string; slug: string | null }> {
  const previous = await prismaWrite.room.findUnique({
    where: { id: roomId },
    select: { slug: true },
  });

  const updated = await prismaWrite.room.update({
    where: { id: roomId },
    data: { slug },
    select: { id: true, slug: true },
  });

  // Invalidate resolveRoomId()'s cache: the old slug now points nowhere, and
  // the new slug may have been negative-cached ("not found") by an earlier
  // lookup before this room claimed it.
  resolveRoomIdCache.delete(roomId);
  if (previous?.slug) resolveRoomIdCache.delete(previous.slug);
  if (slug) resolveRoomIdCache.delete(slug);

  return updated;
}

/**
 * P093 – Set, change, or clear a room's password. Pass `passwordHash: null`
 * to remove password protection entirely. The caller is responsible for
 * hashing (see lib/passwordHashing.ts) — this function only persists.
 */
export async function setRoomPassword(
  roomId: string,
  passwordHash: string | null,
): Promise<void> {
  await prismaWrite.room.update({
    where: { id: roomId },
    data: { passwordHash },
  });
}

/** P093 – Returns whether a room currently has a password set. Read-only; safe on the replica. */
export async function getRoomHasPassword(roomId: string): Promise<boolean> {
  const room = await prismaRead.room.findUnique({
    where: { id: roomId },
    select: { passwordHash: true },
  });
  return room?.passwordHash != null;
}

/**
 * P093 – Returns the room's password hash (for verification by the unlock
 * route) and ownerId (so the caller can special-case the owner). Returns
 * null when the room doesn't exist.
 */
export async function getRoomPasswordHash(
  roomId: string,
): Promise<{ passwordHash: string | null; ownerId: string | null } | null> {
  return prismaRead.room.findUnique({
    where: { id: roomId },
    select: { passwordHash: true, ownerId: true },
  });
}

/**
 * Fetch a page of commits for a room (newest first) with cursor-based pagination.
 * Returns the commits array and a `nextCursor` SHA (null when no more pages).
 */
export async function getCommitPage(
  roomId: string,
  take: number,
  cursor?: string,
  shas?: Set<string> | null,
): Promise<{
  commits: Array<{
    sha: string;
    parentSha: string | null;
    branch: string;
    message: string;
    createdAt: Date;
    isMerge: boolean;
  }>;
  nextCursor: string | null;
}> {
  const rows = await prismaRead.commit.findMany({
    where: { roomId, ...onlyShas(shas) },
    orderBy: { createdAt: "desc" },
    take: take + 1,
    ...(cursor ? { cursor: { sha: cursor }, skip: 1 } : {}),
    select: {
      sha: true,
      parentSha: true,
      branch: true,
      message: true,
      createdAt: true,
      isMerge: true,
    },
  });
  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  const nextCursor = hasMore ? (page[page.length - 1]?.sha ?? null) : null;
  return { commits: page, nextCursor };
}

// ─── Invitation helpers (BUG-001) ────────────────────────────────────────────

/**
 * Persist a new room invitation.
 */
export async function createRoomInvitation(data: {
  token: string;
  roomId: string;
  createdBy: string;
  expiresAt: Date;
  maxUses: number;
}): Promise<void> {
  await prismaWrite.roomInvitation.create({ data });
}

/**
 * Delete all invitations for a room. Returns the number of deleted records.
 */
export async function revokeRoomInvitations(roomId: string): Promise<number> {
  const result = await prismaWrite.roomInvitation.deleteMany({ where: { roomId } });
  return result.count;
}

/**
 * Return an invitation by token, including the room's isPublic flag.
 * Returns null when the token does not exist.
 */
export async function getInvitationByToken(token: string): Promise<{
  roomId: string;
  expiresAt: Date;
  maxUses: number;
  useCount: number;
  room: { isPublic: boolean };
} | null> {
  return prismaRead.roomInvitation.findUnique({
    where: { token },
    select: {
      roomId: true,
      expiresAt: true,
      maxUses: true,
      useCount: true,
      room: { select: { isPublic: true } },
    },
  });
}

/**
 * Atomically increment a token's useCount, enforcing maxUses at the DB level.
 * Returns true when the increment succeeded (i.e. there was a remaining use),
 * false when the invitation was already exhausted (concurrent race or invalid token).
 */
export async function consumeInvitationToken(
  token: string,
  maxUses: number,
): Promise<boolean> {
  const result = await prismaWrite.roomInvitation.updateMany({
    where: { token, useCount: { lt: maxUses } },
    data: { useCount: { increment: 1 } },
  });
  return result.count > 0;
}

/**
 * Walk the parentSha chain backwards from `sha`, replaying DELTA commits
 * against their parents, until a SNAPSHOT or root is reached.
 * Returns the reconstructed canvas JSON object, or null when the commit does not exist.
 * Maximum chain depth is capped to prevent infinite loops on corrupt data.
 */
export async function resolveCommitCanvas(
  sha: string,
  roomId: string,
  maxDepth = 10_000,
): Promise<object | null> {
  type CommitRow = {
    sha: string;
    parentSha: string | null;
    canvasJson: Prisma.JsonValue;
    storageType: CommitStorageType;
  };

  const chain: CommitRow[] = [];

  const rows = await prismaRead.$queryRaw<CommitRow[]>`
    WITH RECURSIVE commit_chain AS (
      SELECT sha, "parentSha", "canvasJson", "storageType", 1 as depth
      FROM "Commit"
      WHERE "roomId" = ${roomId} AND sha = ${sha}

      UNION ALL

      SELECT c.sha, c."parentSha", c."canvasJson", c."storageType", cc.depth + 1
      FROM "Commit" c
      INNER JOIN commit_chain cc ON c.sha = cc."parentSha"
      WHERE c."roomId" = ${roomId} AND cc."storageType" != 'SNAPSHOT' AND cc.depth < ${maxDepth}
    )
    SELECT sha, "parentSha", "canvasJson", "storageType" FROM commit_chain ORDER BY depth ASC;
  `;

  if (!rows || rows.length === 0) return null;

  for (const row of rows) {
    chain.push(row);
  }

  if (chain.length === 0) return null;

  // Built target → base; replay requires oldest-first.
  chain.reverse();

  const canvasCache = new Map<string, string>();
  for (const c of chain) {
    let canvasStr: string;
    if (c.storageType === CommitStorageType.SNAPSHOT || !c.parentSha) {
      try { canvasStr = JSON.stringify(c.canvasJson); }
      catch { canvasStr = '{"objects":[]}'; }
    } else {
      const parentCanvas = canvasCache.get(c.parentSha) ?? '{"objects":[]}';
      try {
        canvasStr = replayCanvasDelta(parentCanvas, c.canvasJson as unknown as CanvasDelta);
      } catch {
        try { canvasStr = JSON.stringify(c.canvasJson); }
        catch { canvasStr = '{"objects":[]}'; }
      }
    }
    canvasCache.set(c.sha, canvasStr);
  }

  const resolved = canvasCache.get(sha);
  if (!resolved) return null;
  try {
    // P085 – migrate legacy (pre-versioning) commits at read time. Covers
    // both the SNAPSHOT branch above and DELTA-replayed results (whose
    // schemaVersion is inherited from the base snapshot the delta chain was
    // replayed against).
    return migrateCanvasJson(resolved) as object;
  } catch {
    return null;
  }
}

/**
 * Upsert a room membership for `userId`, granting the given `role`.
 * No-op if the user is already a member (does not downgrade existing roles).
 */
export async function addRoomMember(
  roomId: string,
  userId: string,
  role: "OWNER" | "EDITOR" | "COMMITTER" | "VIEWER",
): Promise<void> {
  await prismaWrite.roomMembership.upsert({
    where: { roomId_userId: { roomId, userId } },
    update: {},
    create: { roomId, userId, role },
  });
}

// ─── P091: Room member role management ─────────────────────────────────────

export interface RoomMemberSummary {
  userId: string;
  role: MemberRole;
  joinedAt: Date;
  name: string | null;
  email: string | null;
  /** The room's creator, whose role is always OWNER. */
  isCreator: boolean;
}

/** Lists the room's creator, then all explicit memberships, most-recently-joined first. */
export async function listRoomMembers(roomId: string): Promise<RoomMemberSummary[]> {
  const [room, memberships] = await Promise.all([
    prismaRead.room.findUnique({
      where: { id: roomId },
      select: { ownerId: true, createdAt: true, owner: { select: { name: true, email: true } } },
    }),
    prismaRead.roomMembership.findMany({
      where: { roomId },
      orderBy: { joinedAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
    }),
  ]);
  const members = memberships
    .filter((m) => m.userId !== room?.ownerId)
    .map((m) => ({
      userId: m.userId,
      role: m.role,
      joinedAt: m.joinedAt,
      name: m.user.name,
      email: m.user.email,
      isCreator: false,
    }));
  if (!room?.ownerId) return members;
  const { name = null, email = null } = room.owner ?? {};
  return [
    { userId: room.ownerId, role: "OWNER", joinedAt: room.createdAt, name, email, isCreator: true },
    ...members,
  ];
}

export type SetMemberRoleResult =
  | { ok: true; changed?: { memberName: string | null } }
  | { ok: false; reason: "NOT_A_MEMBER" | "LAST_OWNER" };

/**
 * Updates an existing member's role. Refuses to demote the last remaining
 * OWNER — a room with zero owners can never have its access managed again
 * (P091 security requirement: prevent accidental self-lockout). The room's
 * creator is always an owner, so that role cannot be lowered either.
 */
export async function setRoomMemberRole(
  roomId: string,
  userId: string,
  role: "OWNER" | "EDITOR" | "COMMITTER" | "VIEWER",
): Promise<SetMemberRoleResult> {
  const [room, existing] = await Promise.all([
    prismaWrite.room.findUnique({ where: { id: roomId }, select: { ownerId: true } }),
    prismaWrite.roomMembership.findUnique({
      where: { roomId_userId: { roomId, userId } },
      select: { role: true, user: { select: { name: true } } },
    }),
  ]);
  if (room?.ownerId === userId) return role === "OWNER" ? { ok: true } : { ok: false, reason: "LAST_OWNER" };
  if (!existing) return { ok: false, reason: "NOT_A_MEMBER" };

  if (existing.role === "OWNER" && role !== "OWNER" && !room?.ownerId) {
    const ownerCount = await prismaWrite.roomMembership.count({ where: { roomId, role: "OWNER" } });
    if (ownerCount <= 1) return { ok: false, reason: "LAST_OWNER" };
  }

  await prismaWrite.roomMembership.update({
    where: { roomId_userId: { roomId, userId } },
    data: { role },
  });
  return existing.role === role ? { ok: true } : { ok: true, changed: { memberName: existing.user?.name ?? null } };
}

/**
 * Check that a commit with the given SHA exists and belongs to `roomId`.
 * Returns the SHA when found, null otherwise.
 */
export async function getCommitShaInRoom(
  sha: string,
  roomId: string,
): Promise<string | null> {
  const row = await prismaRead.commit.findUnique({
    where: { sha },
    select: { sha: true, roomId: true },
  });
  return row && row.roomId === roomId ? row.sha : null;
}

/**
 * Return the HEAD SHA for a room from its RoomState record.
 * Returns null when the room has no commits yet.
 */
export async function getRoomHeadSha(roomId: string): Promise<string | null> {
  const state = await prismaRead.roomState.findUnique({
    where: { roomId },
    select: { headSha: true },
  });
  return state?.headSha ?? null;
}

// ─── Share links (P091) ───────────────────────────────────────────────────────

export interface ShareLinkSummary {
  id: string;
  label: string | null;
  scope: ShareScope;
  branches: string[];
  commitSha: string | null;
  permission: SharePermission;
  expiresAt: Date | null;
  maxUses: number | null;
  useCount: number;
  createdAt: Date;
  createdBy: string | null;
}

/**
 * Persist a new share link record.
 * Returns the generated `id` so the caller can embed it in the signed URL.
 */
export async function createShareLink(data: {
  token: string;
  roomId: string;
  createdBy: string | null;
  label?: string;
  scope: ShareScope;
  branches?: string[];
  commitSha?: string;
  permission: SharePermission;
  expiresAt: Date | null;
  maxUses: number | null;
}): Promise<{ id: string }> {
  return prismaWrite.shareLink.create({
    data: {
      token: data.token,
      roomId: data.roomId,
      createdBy: data.createdBy,
      label: data.label ?? null,
      scope: data.scope,
      branches: data.branches ?? [],
      commitSha: data.commitSha ?? null,
      permission: data.permission,
      expiresAt: data.expiresAt,
      maxUses: data.maxUses,
    },
    select: { id: true },
  });
}

/**
 * Return a share link by token, including the room's isPublic flag.
 * Returns null when the token does not exist.
 */
export async function getShareLinkByToken(token: string): Promise<{
  id: string;
  roomId: string;
  scope: ShareScope;
  branches: string[];
  commitSha: string | null;
  permission: SharePermission;
  expiresAt: Date | null;
  maxUses: number | null;
  useCount: number;
  room: { isPublic: boolean };
} | null> {
  return prismaRead.shareLink.findUnique({
    where: { token },
    select: {
      id: true,
      roomId: true,
      scope: true,
      branches: true,
      commitSha: true,
      permission: true,
      expiresAt: true,
      maxUses: true,
      useCount: true,
      room: { select: { isPublic: true } },
    },
  });
}

/**
 * The link that gives access to a room, out of those somebody has opened (`ids`, the latest first).
 * Links to the whole room with more than viewing rights make people members instead.
 */
export async function findShareLinkForRoom(roomId: string, ids: string[]) {
  const links = await prismaWrite.shareLink.findMany({
    where: {
      id: { in: ids },
      roomId,
      AND: [
        { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        { OR: [{ scope: { not: "ROOM" } }, { permission: "VIEW" }] },
      ],
    },
    select: { id: true, scope: true, branches: true, commitSha: true, permission: true, expiresAt: true },
  });
  return links.sort((one, other) => ids.indexOf(one.id) - ids.indexOf(other.id))[0] ?? null;
}

/**
 * Atomically increment a share link's useCount, enforcing maxUses.
 * Returns true when the increment succeeded (still had a remaining use).
 * When `maxUses` is null (unlimited), always increments and returns true.
 *
 * The caller fetches the link record (including `maxUses`) before calling this
 * function. Passing `maxUses` from that fetch is safe because the conditional
 * `updateMany` WHERE clause (`useCount: { lt: maxUses }`) is evaluated
 * atomically in the database — concurrent calls cannot both succeed once the
 * limit is reached, preventing TOCTOU over-use.
 */
export async function consumeShareLink(
  token: string,
  maxUses: number | null,
): Promise<boolean> {
  if (maxUses === null) {
    // Unlimited — verify the token exists without writing a hot-row increment.
    // useCount is not tracked for unlimited links since it serves no enforcement
    // purpose when there is no cap.
    const exists = await prismaWrite.shareLink.findFirst({
      where: { token },
      select: { id: true },
    });
    return exists !== null;
  }
  // Conditional update prevents TOCTOU race when maxUses is finite.
  const result = await prismaWrite.shareLink.updateMany({
    where: { token, useCount: { lt: maxUses } },
    data: { useCount: { increment: 1 } },
  });
  return result.count > 0;
}

/**
 * Return all share links for a room, ordered newest-first.
 * The `token` field is intentionally excluded to avoid leaking tokens in list responses.
 */
export async function listShareLinks(roomId: string): Promise<ShareLinkSummary[]> {
  return prismaRead.shareLink.findMany({
    where: { roomId },
    select: {
      id: true,
      label: true,
      scope: true,
      branches: true,
      commitSha: true,
      permission: true,
      expiresAt: true,
      maxUses: true,
      useCount: true,
      createdAt: true,
      createdBy: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Delete a single share link by `id` within a room.
 * Returns true when a record was deleted, false when not found.
 */
export async function revokeShareLink(
  id: string,
  roomId: string,
): Promise<boolean> {
  const result = await prismaWrite.shareLink.deleteMany({
    where: { id, roomId },
  });
  return result.count > 0;
}

/**
 * Delete all share links for a room. Returns the number of deleted records.
 */
export async function revokeAllShareLinks(roomId: string): Promise<number> {
  const result = await prismaWrite.shareLink.deleteMany({ where: { roomId } });
  return result.count;
}

// ─── Room email subscriptions (P094) ───────────────────────────────────────

export interface RoomSubscriptionSummary {
  id: string;
  roomId: string;
  frequency: DigestFrequency;
  createdAt: Date;
  roomSlug: string | null;
  roomName: string | null;
}

/**
 * Create or update the calling user's subscription for a room. Upsert:
 * changing frequency on an existing subscription does not reset
 * `lastSentAt` (a user switching from DAILY to HOURLY still only gets
 * caught up on activity since their last digest, not a duplicate one).
 */
export async function upsertRoomSubscription(
  roomId: string,
  userId: string,
  frequency: DigestFrequency,
): Promise<void> {
  await prismaWrite.roomSubscription.upsert({
    where: { roomId_userId: { roomId, userId } },
    create: { roomId, userId, frequency },
    update: { frequency },
  });
}

/** Removes a user's subscription to a room. Returns true if a row was deleted. */
export async function deleteRoomSubscription(roomId: string, userId: string): Promise<boolean> {
  const result = await prismaWrite.roomSubscription.deleteMany({ where: { roomId, userId } });
  return result.count > 0;
}

/** Removes a subscription by its own id (used by the one-click unsubscribe link). */
export async function deleteRoomSubscriptionById(id: string): Promise<boolean> {
  const result = await prismaWrite.roomSubscription.deleteMany({ where: { id } });
  return result.count > 0;
}

/** Returns the calling user's subscription for a room, or null if not subscribed. */
export async function getRoomSubscription(
  roomId: string,
  userId: string,
): Promise<{ id: string; frequency: DigestFrequency } | null> {
  return prismaRead.roomSubscription.findUnique({
    where: { roomId_userId: { roomId, userId } },
    select: { id: true, frequency: true },
  });
}

const roomForSubscriber = {
  slug: true, name: true, passwordHash: true, isPublic: true, ownerId: true, memberships: { select: { userId: true } },
} as const;

/** Whether somebody with a subscription may (still) hear about the room. */
function canFollow(
  room: { isPublic: boolean; ownerId: string | null; memberships: { userId: string }[] }, userId: string,
): boolean {
  return room.isPublic || room.ownerId === userId || room.memberships.some((member) => member.userId === userId);
}

/** Lists all of a user's active room subscriptions, newest-first — for the dashboard. */
export async function getUserSubscriptions(userId: string): Promise<RoomSubscriptionSummary[]> {
  const rows = await prismaRead.roomSubscription.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, roomId: true, frequency: true, createdAt: true, room: { select: roomForSubscriber } },
  });
  return rows.map((r) => ({
    id: r.id, roomId: r.roomId, frequency: r.frequency, createdAt: r.createdAt,
    roomSlug: canFollow(r.room, userId) ? r.room.slug : null,
    roomName: canFollow(r.room, userId) ? visibleName(r.room, userId) : null,
  }));
}

/**
 * P094 – Atomically claims a due subscription for digest dispatch.
 *
 * The digest job SELECTs candidate subscriptions (via getDueSubscriptions)
 * then calls this for each before actually sending an email. The WHERE
 * clause (`lastSentAt IS NULL OR lastSentAt < windowStart`) means only one
 * concurrent caller's UPDATE can match a given row — safe under multiple
 * server instances running the same interval-based job without a Redis
 * lock. Returns true if this call won the claim (an email should be sent);
 * false means another instance already claimed (or is claiming) it this
 * cycle.
 */

/**
 * P094 – Atomically claims multiple due subscriptions for digest dispatch in a single query.
 *
 * Like claimSubscriptionForDigest, but operates on a batch to resolve N+1 querying.
 * Returns the array of subscription IDs that were successfully claimed by this process.
 */
export async function claimSubscriptionsForDigestBatch(
  ids: string[],
  windowStart: Date,
  sentAt: Date,
): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await prismaWrite.$queryRaw<{ id: string }[]>`
    UPDATE "RoomSubscription"
    SET "lastSentAt" = ${sentAt}
    WHERE id IN (${Prisma.join(ids)})
      AND ("lastSentAt" IS NULL OR "lastSentAt" < ${windowStart})
    RETURNING id;
  `;
  return rows.map((r) => r.id);
}

export async function claimSubscriptionForDigest(
  id: string,
  windowStart: Date,
  sentAt: Date,
): Promise<boolean> {
  const result = await prismaWrite.roomSubscription.updateMany({
    where: { id, OR: [{ lastSentAt: null }, { lastSentAt: { lt: windowStart } }] },
    data: { lastSentAt: sentAt },
  });
  return result.count > 0;
}

/**
 * P094 – Reverts a claim made by claimSubscriptionForDigest() when the
 * email send itself failed, restoring `previousLastSentAt` so the
 * subscription is "due" again on the next job tick rather than silently
 * skipping that digest until the next full window (an hour/day later).
 * This is the retry mechanism referenced in the proposal's reliability
 * requirement — retried on the next tick rather than true exponential
 * backoff, since the job itself already runs on a fixed interval.
 *
 * Guarded by an `updatedAt`-free compare against `sentAt` implicitly via
 * the caller passing back exactly the value it just set: if a *different*
 * job run already re-claimed this subscription in the meantime (e.g. this
 * one was slow and another instance's tick already retried it), this
 * no-ops rather than clobbering that newer claim.
 */
export async function revertDigestClaims(
  claims: Array<{ id: string; previousLastSentAt: Date | null }>,
  sentAt: Date,
): Promise<void> {
  const byPrevious = new Map<number | null, string[]>();
  for (const c of claims) {
    const key = c.previousLastSentAt ? c.previousLastSentAt.getTime() : null;
    let list = byPrevious.get(key);
    if (!list) {
      list = [];
      byPrevious.set(key, list);
    }
    list.push(c.id);
  }

  const ops = [];
  for (const [timeKey, ids] of byPrevious.entries()) {
    ops.push(
      prismaWrite.roomSubscription.updateMany({
        where: { id: { in: ids }, lastSentAt: sentAt },
        data: { lastSentAt: timeKey !== null ? new Date(timeKey) : null },
      })
    );
  }

  if (ops.length > 0) {
    await prismaWrite.$transaction(ops);
  }
}

/**
 * P094 – Returns subscriptions of the given frequency that are due for a
 * digest (never sent, or last sent before `windowStart`), along with the
 * subscriber's email and room slug for composing the digest.
 */
export async function getDueSubscriptions(
  frequency: DigestFrequency,
  windowStart: Date,
): Promise<Array<{ id: string; roomId: string; userId: string; userEmail: string; roomSlug: string | null; lastSentAt: Date | null }>> {
  const rows = await prismaRead.roomSubscription.findMany({
    where: {
      frequency,
      OR: [{ lastSentAt: null }, { lastSentAt: { lt: windowStart } }],
      user: { email: { not: null } },
    },
    select: {
      id: true,
      roomId: true,
      userId: true,
      lastSentAt: true,
      user: { select: { email: true } },
      room: { select: roomForSubscriber },
    },
  });
  return rows
    .filter((r): r is typeof r & { user: { email: string } } => r.user.email !== null && canFollow(r.room, r.userId))
    .map((r) => ({ id: r.id, roomId: r.roomId, userId: r.userId, userEmail: r.user.email, roomSlug: r.room.slug, lastSentAt: r.lastSentAt }));
}

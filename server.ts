
import { createWsConnectionHandler, recheckExpired, recheckRoom } from "./lib/server/wsConnectionHandler.js";
import { dbLoadSnapshot } from "./lib/db/dbLoadSnapshot.js";
/**
 * SketchGit custom Node.js server.
 *
 * Combines the Next.js request handler with a WebSocket room server.
 *
 * P013 – migrated from server.mjs to TypeScript for full type safety.
 * P015 – per-IP WebSocket connection limiting to prevent resource exhaustion.
 * P019 – WebSocket Origin validation (cross-site WebSocket hijacking prevention).
 * P023 – /api/health and /api/ready endpoints; graceful SIGTERM shutdown.
 * P027 – environment variables validated at startup via validateEnv().
 * P012 – Optional Redis Pub/Sub for horizontal scalability across multiple
 *         server instances.  When REDIS_URL is set, every WebSocket message is
 *         published to `sketchgit:room:<roomId>` so that peer instances can
 *         relay it to their locally-connected clients.  When REDIS_URL is
 *         absent the server operates in single-process mode (existing behaviour).
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import next from "next";
import { WebSocketServer, WebSocket } from "ws";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pino from "pino";
import { validateEnv } from "./lib/env.js";
import type { WsMessage } from "./lib/sketchgit/types.js";
import { createRoomSnapshotCache } from "./lib/cache/roomSnapshotCache.js";
import { ensureRoom, pruneInactiveRooms, type ClientRole } from "./lib/db/roomRepository.js";
import { announceCleanup } from "./lib/server/retention.js";
import { runDigestJob } from "./lib/server/digestJob.js";
import { wrapWithReadFallback } from "./lib/db/prisma.js";
import { checkDbHealth } from "./lib/db/health.js";
import { parseAllowedOrigins } from "./lib/server/allowedOrigins.js";
import { parseCookies } from "./lib/server/cookieHelpers.js";
import { CLIENT_IP_HEADER, clientIpFromConnection } from "./lib/server/clientIp.js";
import { mayReceive, withoutHiddenBranches } from "./lib/server/wsScope.js";
import type { AccessScope } from "./lib/server/roomAccess.js";
import { getGlobalPresence } from "./lib/server/presence.js";
import { initRoomBroadcaster } from "./lib/server/wsRoomBroadcaster.js";
import { shutdownTelemetry } from "./lib/telemetry.js";
import { wsConnectionGauge } from "./lib/server/metrics.js";
import { pseudonymizeIp } from "./lib/server/ipPseudonymization.js";

// ─── Startup env validation ───────────────────────────────────────────────────
const env = validateEnv();

const dev = env.NODE_ENV !== "production";
const host = "0.0.0.0";
const port = env.PORT;

// ─── Structured logger ────────────────────────────────────────────────────────
const logger = pino({
  level: env.LOG_LEVEL,
  transport: dev ? { target: "pino-pretty", options: { colorize: true } } : undefined,
});

// On the first HTTP request Next.js adds its own "upgrade" listener to the
// server it runs on, and that listener ends every upgrade whose path matches a
// route, /ws included. It gets a server that never listens instead; the
// upgrade handler below decides what to pass on to it.
const nextUpgrades = createServer();
const app = next({ dev, hostname: host, port, httpServer: nextUpgrades });
const handle = app.getRequestHandler();

// ─── Database ────────────────────────────────────────────────────────────────
// DATABASE_URL is guaranteed to be present (validated above).
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
  log: ["warn", "error"],
});

// P088 – read replica for the WS layer's own DB calls (room-snapshot loads on
// reconnect). Reuses the same `prisma` instance when no replica is configured
// so no extra connection pool is opened.
// `prismaReplica` is the raw client — used ONLY for the health check below,
// which must observe the replica's real connectivity, not a masked fallback.
// `prismaReplicaRead` is the fallback-wrapped version (see lib/db/prisma.ts's
// wrapWithReadFallback, reused here so both DB access paths in this app get
// identical replica→primary resilience) — passed to the WS connection
// handler for actual application reads.
const prismaReplica: PrismaClient = env.DATABASE_URL_REPLICA
  ? new PrismaClient({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL_REPLICA,
        max: env.DB_REPLICA_POOL_SIZE,
      }),
      log: ["warn", "error"],
    })
  : prisma;
const prismaReplicaRead: PrismaClient = wrapWithReadFallback(prismaReplica, prisma);

// ─── P012: Redis Pub/Sub (optional) ──────────────────────────────────────────
// Two separate ioredis connections are required: one for publishing and one for
// subscribing (a connection that has called SUBSCRIBE cannot issue other commands).
// Both clients are null when REDIS_URL is absent; in that case all traffic stays
// local-only (existing single-instance behaviour).

/** Prefix for all room channels to avoid collisions with other Redis users. */
const REDIS_CHANNEL_PREFIX = "sketchgit:room:";

/** P035: Prefix for per-room presence hashes. */
const REDIS_PRESENCE_PREFIX = "sketchgit:presence:";

/**
 * Unique identifier for this server instance.
 * Embedded in every Redis envelope so that the pmessage subscriber can
 * recognise and skip messages it published itself, preventing local clients
 * from receiving duplicate delivery (once from the local broadcast and once
 * from the Redis relay).
 */
const SERVER_INSTANCE_ID = randomUUID();

type RedisClient = import("ioredis").default;

let redisPub: RedisClient | null = null;
let redisSub: RedisClient | null = null;

/** True once the Redis subscriber is connected and listening. */
let redisReady = false;

async function initRedis(): Promise<void> {
  const mode = env.REDIS_MODE;

  // Standalone mode requires REDIS_URL; other modes have their own checks.
  if (mode === "standalone" && !env.REDIS_URL) return;
  if (mode === "sentinel" && !env.REDIS_SENTINEL_HOSTS) return;
  if (mode === "cluster" && !env.REDIS_CLUSTER_NODES) return;

  const { default: Redis } = await import("ioredis");

  /** Parse comma-separated "host:port" into ioredis node objects. */
  function parseNodes(csv: string): Array<{ host: string; port: number }> {
    return csv.split(",").map((e) => {
      const t = e.trim();
      const c = t.lastIndexOf(":");
      return c === -1
        ? { host: t, port: 6379 }
        : { host: t.slice(0, c), port: parseInt(t.slice(c + 1), 10) || 6379 };
    });
  }

  const standaloneOpts = {
    lazyConnect: true,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    retryStrategy: (times: number) => Math.min(times * 200, 5_000),
  };

  function makeClient(): RedisClient {
    if (mode === "sentinel") {
      return new Redis({
        sentinels: parseNodes(env.REDIS_SENTINEL_HOSTS!),
        name: env.REDIS_SENTINEL_NAME,
        lazyConnect: true,
        maxRetriesPerRequest: 3,
      }) as unknown as RedisClient;
    }
    if (mode === "cluster") {
      return new Redis.Cluster(parseNodes(env.REDIS_CLUSTER_NODES!), {
        redisOptions: { maxRetriesPerRequest: 3 },
        clusterRetryStrategy: (times: number) => Math.min(times * 200, 5_000),
        lazyConnect: true,
      }) as unknown as RedisClient;
    }
    // standalone
    return new Redis(env.REDIS_URL!, standaloneOpts);
  }

  redisPub = makeClient();
  redisSub = makeClient();

  redisPub.on("error", (err) => logger.error({ err }, "redis: pub connection error"));
  redisSub.on("error", (err) => logger.error({ err }, "redis: sub connection error"));

  await Promise.all([redisPub.connect(), redisSub.connect()]);

  // Subscribe to all room channels using a wildcard pattern.
  // When a peer instance publishes a message we receive it here and relay it
  // to locally-connected WebSocket clients.
  await redisSub.psubscribe(`${REDIS_CHANNEL_PREFIX}*`);

  const { handleRedisPmessage } = await import("./lib/server/redisPmessage.js");
  redisSub.on("pmessage", (_pattern: string, channel: string, data: string) => {
    handleRedisPmessage(
      channel,
      data,
      REDIS_CHANNEL_PREFIX,
      SERVER_INSTANCE_ID,
      logger,
      broadcastLocalRoom
    );
  });

  redisReady = true;
  logger.info("redis: pub/sub connected and ready");
}

// ─── In-memory state ──────────────────────────────────────────────────────────

type ClientState = WebSocket & AccessScope & {
  clientId: string;
  roomId: string;
  userId: string | null;
  /** P034: resolved access role for this client (set after checkRoomAccess) */
  role: ClientRole;
  displayName: string;
  displayColor: string;
  /** P079 – current branch the client has checked out (default: 'main') */
  currentBranch: string;
  /** P079 – HEAD SHA for the client's current branch tip */
  currentHeadSha: string | null;
  /** The share link the client joined through, and when it ends. */
  linkId: string | null;
  accessExpiresAt: Date | null;
  /** Internal: user id resolved during WebSocket upgrade */
  _userId?: string | null;
  /** Internal: remote IP captured during the HTTP upgrade */
  _ip: string;
  /** Internal: raw Cookie header captured during the HTTP upgrade (P091) */
  _cookieHeader?: string | undefined;
};

const rooms = new Map<string, Map<string, ClientState>>();

// P061 – report the live WebSocket connection count on each metrics export tick.
wsConnectionGauge.addCallback((result) => {
  let total = 0;
  for (const room of rooms.values()) total += room.size;
  result.observe(total);
});

// P030 – LRU snapshot cache to avoid re-loading DB state on every connection.
const roomCache = createRoomSnapshotCache();

// Track pending cleanup timers so that a reconnecting client cancels the timer.
const roomCleanupTimers = new Map<string, ReturnType<typeof setTimeout>>();

// P044 – per-room debounce timers for presence broadcasts.
const presenceDebounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

// P044 – configurable debounce window; expose via env: PRESENCE_DEBOUNCE_MS (default: 80).
const PRESENCE_DEBOUNCE_MS = env.PRESENCE_DEBOUNCE_MS;

// P015 – per-IP WebSocket connection counter
const connectionsPerIp = new Map<string, number>();
const MAX_CONNECTIONS_PER_IP = 20;

// How long (ms) to keep an empty room alive in case clients reconnect.
const ROOM_CLEANUP_DELAY_MS = 60_000;

// P043 – Drain window for in-flight DB writes before shutdown.
const SHUTDOWN_DRAIN_MS = env.SHUTDOWN_DRAIN_MS;

/** Count of database write operations currently in progress. */
let inFlightWrites = 0;

/** Resolvers waiting for in-flight writes to reach zero (used during shutdown). */
const drainWaiters: Array<() => void> = [];

export function beginWrite(): void {
  inFlightWrites++;
}

export function endWrite(): void {
  inFlightWrites--;
  if (inFlightWrites <= 0) {
    inFlightWrites = 0;
    drainWaiters.splice(0).forEach((resolve) => resolve());
  }
}

/** Resolve when in-flight writes reach zero, or after `timeoutMs`. */
function waitForDrain(timeoutMs: number): Promise<void> {
  if (inFlightWrites === 0) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const drainFn = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      const idx = drainWaiters.indexOf(drainFn);
      if (idx !== -1) drainWaiters.splice(idx, 1);
      resolve();
    }, timeoutMs);
    drainWaiters.push(drainFn);
  });
}

// Test exports
export const _test_waitForDrain = waitForDrain;
export const _test_getInFlightWrites = () => inFlightWrites;
export const _test_getDrainWaiters = () => drainWaiters;

// Server-side heartbeat: broadcast a ping to all clients every 25 s.
const PING_INTERVAL_MS = 25_000;

// P019 – allowed WebSocket origins (CSRF protection)
// Browsers always send the Origin header on WebSocket upgrades.
// Server-to-server / CLI tools typically omit it (we allow those through).
// Origins are normalised via `new URL(...).origin` so that trailing slashes
// or differences in case do not cause legitimate upgrades to be rejected.
// Treat an empty/whitespace-only WS_ALLOWED_ORIGINS as unset so we always
// fall back to NEXTAUTH_URL rather than producing an empty allow-list that
// would reject all browser upgrades.
const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.WS_ALLOWED_ORIGINS, env.NEXTAUTH_URL);

// P023 – readiness flag: false until the HTTP server is fully listening
let isReady = false;
let isShuttingDown = false;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function safeRoomId(value: string | null): string {
  const trimmed = (value ?? "default").trim().slice(0, 40);
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, "-") || "default";
}

function safeName(value: string | null): string {
  return (value ?? "User").trim().slice(0, 24) || "User";
}

function safeColor(value: string | null): string {
  const c = (value ?? "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c : "#7c6eff";
}

/**
 * P047 – Normalise a branch name coming from an untrusted WebSocket client.
 * Allows letters, digits, `/`, `_`, `-`, `.` (standard git branch-name chars).
 * Slices to 100 characters and replaces all other characters with `-`.
 * Returns "main" as a safe default when the value is empty or null.
 */
export function safeBranchName(value: string | null | undefined): string {
  const trimmed = (value ?? "main").trim().slice(0, 100);
  return trimmed.replace(/[^a-zA-Z0-9/_\-.]/g, "-") || "main";
}

/**
 * P047 – Normalise a commit message coming from an untrusted client.
 * Strips leading/trailing whitespace and caps at 500 characters.
 */
export function safeCommitMessage(value: string | null | undefined): string {
  return (value ?? "").trim().slice(0, 500) || "(no message)";
}
function getRoom(roomId: string): Map<string, ClientState> {
  if (!rooms.has(roomId)) rooms.set(roomId, new Map());
  return rooms.get(roomId)!;
}

function sendTo(ws: WebSocket, payload: WsMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

/**
 * Broadcast a message to all locally-connected clients in a room.
 * This is the inner function; use `broadcastRoom` for normal use (which also
 * publishes to Redis so peer instances can relay the message).
 */
function broadcastLocalRoom(
  roomId: string,
  payload: WsMessage,
  excludeClientId: string | null = null,
): void {
  // Commits are written by the route handlers, here or on another instance. The
  // next client to join has to load the new state.
  // "access-changed" is also how a deleted room is announced.
  if (["commit", "branch-update", "access-changed"].includes(payload.type)) roomCache.invalidate(roomId);

  if (payload.type === "access-changed") {
    void recheckRoom(roomId, { rooms, sendTo, logger });
    return;
  }

  const room = rooms.get(roomId);
  if (!room) return;
  const sender = room.get(String(payload.senderId ?? excludeClientId ?? ""));
  for (const [clientId, client] of room.entries()) {
    if (excludeClientId && clientId === excludeClientId) continue;
    if (mayReceive(client, payload, sender)) sendTo(client, withoutHiddenBranches(client, payload));
  }
}

/**
 * P012: Broadcast a message to all clients in a room.
 *  - Local delivery is synchronous (sub-millisecond).
 *  - When Redis is available the message is also published to the room channel
 *    so that peer server instances relay it to their locally-connected clients.
 *    The `excludeClientId` is embedded in the envelope so that receiving
 *    instances can exclude the originating client and avoid echo-loops.
 */
function broadcastRoom(
  roomId: string,
  payload: WsMessage,
  excludeClientId: string | null = null,
): void {
  // 1. Local broadcast (always, immediate)
  broadcastLocalRoom(roomId, payload, excludeClientId);

  // 2. Cross-instance broadcast via Redis (when available)
  if (redisPub && redisReady) {
    const envelope = JSON.stringify({ from: excludeClientId ?? "", instanceId: SERVER_INSTANCE_ID, payload });
    redisPub.publish(`${REDIS_CHANNEL_PREFIX}${roomId}`, envelope).catch((err) => {
      logger.warn({ roomId, err }, "redis: publish failed");
    });
  }
}

/** P035: TTL in seconds for the per-room presence Hash in Redis (2× heartbeat cycle). */
const REDIS_PRESENCE_TTL_SECONDS = 30;

/**
 * P035 – Return the merged list of clients from all server instances for a room.
 * Falls back to the local client list when Redis is unavailable.
 */


function pushPresence(roomId: string): void {
  const room = rooms.get(roomId);
  // Compute local client list regardless of Redis availability
  const localClients: Array<{ clientId: string; name: string; color: string; userId: string | null; branch: string; headSha: string | null }> = [];
  if (room) {
    for (const [clientId, client] of room.entries()) {
      localClients.push({
        clientId,
        name: client.displayName,
        color: client.displayColor,
        userId: client.userId ?? null,
        branch: client.currentBranch,
        headSha: client.currentHeadSha,
      });
    }
  }

  if (redisPub && redisReady) {
    // P035: Publish this instance's client list to Redis atomically (HSET + EXPIRE
    // in a pipeline to prevent the Hash from outliving a crashed instance).
    const key = `${REDIS_PRESENCE_PREFIX}${roomId}`;
    const pipeline = redisPub.pipeline();
    pipeline.hset(key, SERVER_INSTANCE_ID, JSON.stringify(localClients));
    pipeline.expire(key, REDIS_PRESENCE_TTL_SECONDS);
    // Fetch global merged list, then broadcast
    void pipeline.exec().then(() =>
      getGlobalPresence(roomId, localClients, redisPub, redisReady, logger).then((clients) => {
        broadcastLocalRoom(roomId, { type: "presence", roomId, clients });
      }).catch((err) => {
        logger.warn({ roomId, err }, "redis: presence merge failed");
        broadcastLocalRoom(roomId, { type: "presence", roomId, clients: localClients });
      }),
    );
  } else {
    // Single-instance: broadcast local-only presence immediately
    broadcastLocalRoom(roomId, { type: "presence", roomId, clients: localClients });
  }
}

/**
 * P044 – Schedule a debounced presence broadcast for the given room.
 * Multiple calls within PRESENCE_DEBOUNCE_MS are coalesced into a single
 * broadcast, which reflects the stable room state after a burst of joins or
 * disconnects.  Immediate welcome delivery is unaffected (no delay on "welcome").
 */
function schedulePushPresence(roomId: string): void {
  const existing = presenceDebounceTimers.get(roomId);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    presenceDebounceTimers.delete(roomId);
    pushPresence(roomId);
  }, PRESENCE_DEBOUNCE_MS);

  presenceDebounceTimers.set(roomId, timer);
}

// ─── REST API broadcaster (shared with Next.js route handlers) ────────────────

/**
 * Initialise the wsRoomBroadcaster singleton so that Next.js API route
 * handlers can push WS messages to connected room clients.  Must be called
 * after `broadcastRoom`, `schedulePushPresence`, and `rooms` are available.
 */
initRoomBroadcaster({
  broadcast: broadcastRoom,
  updateClient: (roomId, clientId, updates, linkId) => {
    const room = rooms.get(roomId);
    if (!room) return;
    const client = room.get(clientId);
    if (!client || client.linkId !== linkId) return;
    if (updates.displayName !== undefined) client.displayName = updates.displayName;
    if (updates.displayColor !== undefined) client.displayColor = updates.displayColor;
    if (updates.currentBranch !== undefined) client.currentBranch = updates.currentBranch;
    if (updates.currentHeadSha !== undefined) client.currentHeadSha = updates.currentHeadSha;
  },
  schedulePresence: schedulePushPresence,
  updateClientRole: (roomId, userId, role) => {
    const room = rooms.get(roomId);
    if (!room) return;
    for (const client of room.values()) {
      if (client.userId !== userId) continue;
      client.role = role as ClientRole;
      sendTo(client, { type: "role-update", role } as unknown as WsMessage);
    }
  },
});

// ─── Session parsing ──────────────────────────────────────────────────────────

const SESSION_COOKIE_NAMES = ["__Secure-authjs.session-token", "authjs.session-token"];

export async function resolveUserId(req: IncomingMessage): Promise<string | null> {
  try {
    const { decode } = await import("@auth/core/jwt");
    const cookies = parseCookies(req.headers["cookie"]);
    // Auth.js picks the name by protocol: plain HTTP deployments have no __Secure- cookie.
    const tokenName = SESSION_COOKIE_NAMES.find((name) => cookies[name]) ?? "";
    const token = cookies[tokenName];
    if (!token) return null;
    const decoded = await decode({
      token,
      secret: env.AUTH_SECRET,
      salt: tokenName,
    });
    return (decoded as { sub?: string } | null)?.sub ?? null;
  } catch {
    return null;
  }
}

// ─── Persistence helpers ──────────────────────────────────────────────────────

async function dbEnsureRoom(roomId: string, ownerId: string | null): Promise<void> {
  try {
    await ensureRoom(roomId, ownerId);
  } catch (err) {
    logger.error({ roomId, err }, "db.ensureRoom failed");
  }
}



// ─── Server ───────────────────────────────────────────────────────────────────

// P012: Start Redis connection before the HTTP server so the pub/sub channel
// is ready when the first WebSocket client connects.  Redis failure is
// non-fatal: the server continues in local-only mode.
void initRedis().catch((err) =>
  logger.error({ err }, "redis: initRedis failed – running in local-only mode"),
);

// P032 – periodic room pruning job
async function executePruningRun(retentionDays: number, eventRetentionDays: number) {
  const activeRoomIds = [...rooms.keys()];
  try {
    const count = await pruneInactiveRooms(retentionDays, activeRoomIds, eventRetentionDays);
    if (count > 0) {
      logger.info({ count, retentionDays }, "pruning: removed inactive rooms");
    }
  } catch (err: unknown) {
    logger.error({ err }, "pruning: failed to prune inactive rooms");
  }
}

function startPruningJob(intervalMs: number, retentionDays: number, eventRetentionDays: number): ReturnType<typeof setInterval> {
  let running = false;
  const timer = setInterval(() => {
    if (running) {
      logger.warn("pruning: previous job still running, skipping this interval");
      return;
    }
    running = true;
    void executePruningRun(retentionDays, eventRetentionDays).finally(() => {
      running = false;
    });
  }, intervalMs);
  timer.unref();
  return timer;
}

// The share dialog tells people about it, only where the job runs.
announceCleanup(env.PRUNE_INACTIVE_ROOMS_DAYS);
let pruneJobTimer: ReturnType<typeof setInterval> | null = null;
pruneJobTimer = startPruningJob(
  env.PRUNE_INTERVAL_HOURS * 60 * 60 * 1000,
  env.PRUNE_INACTIVE_ROOMS_DAYS,
  env.ROOM_EVENT_RETENTION_DAYS,
);

// P094 – periodic room activity digest job. Same setInterval + reentrancy-
// guard pattern as the pruning job above; multi-instance safety comes from
// runDigestJob()'s own atomic claim on each subscription (see
// lib/server/digestJob.ts), not from anything server.ts needs to coordinate.
function startDigestJob(intervalMs: number): ReturnType<typeof setInterval> {
  let running = false;
  const timer = setInterval(() => {
    if (running) {
      logger.warn("digest: previous job still running, skipping this interval");
      return;
    }
    running = true;
    void runDigestJob()
      .then((result) => {
        const totalSent = result.HOURLY.sent + result.DAILY.sent;
        if (totalSent > 0) {
          logger.info({ result }, "digest: sent room activity emails");
        }
      })
      .catch((err: unknown) => logger.error({ err }, "digest: job run failed"))
      .finally(() => {
        running = false;
      });
  }, intervalMs);
  timer.unref();
  return timer;
}

const digestJobTimer = startDigestJob(env.DIGEST_JOB_INTERVAL_MINUTES * 60 * 1000);

/**
 * P042 – Helper to wrap an async event-handler in a synchronous callback.
 * Catches any rejection from the async body and logs it, preventing unhandled
 * promise rejections from silently crashing the server.
 */

void app.prepare()
  .then(() => {
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      void (async () => {
        // P023 – liveness probe: always returns 200 as long as the process is alive.
        // Orchestrators use this to decide whether to restart the container; a DB
        // outage should NOT trigger a restart (the process itself is healthy).
        if (req.url === "/api/health") {
          // P088 – check the replica independently of the primary so a
          // degraded replica is visible without affecting the primary's
          // reported status. When no replica is configured, prismaReplica
          // is literally `prisma`, so its health is already known from dbOk.
          const dbOk = await checkDbHealth(prisma);
          const dbReplicaOk = prismaReplica === prisma ? dbOk : await checkDbHealth(prismaReplica);
          const payload = JSON.stringify({
            status: "ok",
            uptime: process.uptime(),
            rooms: rooms.size,
            clients: wss.clients.size,
            maxRoomSize: rooms.size > 0 ? Math.max(...[...rooms.values()].map((r) => r.size)) : 0,
            capacityLimit: env.MAX_CLIENTS_PER_ROOM,
            database: dbOk ? "ok" : "unreachable",
            // P088: replica connectivity — reads fall back to the primary
            // automatically (see lib/db/prisma.ts's prismaRead), so a
            // degraded replica does not make the instance unhealthy overall.
            dbReplica: dbReplicaOk ? "ok" : "degraded",
            // P012: include Redis status for ops visibility
            redis: env.REDIS_URL ? (redisReady ? "ok" : "connecting") : "disabled",
            // P030: snapshot cache stats
            cache: roomCache.stats(),
          });
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(payload);
          return;
        }

        // P023 – readiness probe: 503 until the HTTP server is listening AND the
        // database is reachable.  Only then is the instance ready for traffic.
        if (req.url === "/api/ready") {
          const canAcceptTraffic = isReady && (await checkDbHealth(prisma));
          res.writeHead(canAcceptTraffic ? 200 : 503, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ready: canAcceptTraffic }));
          return;
        }

        req.headers[CLIENT_IP_HEADER] = clientIpFromConnection(req.socket.remoteAddress, req.headers["x-forwarded-for"]);
        await handle(req, res);
      })().catch((err: unknown) => {
        logger.error({ err }, "http: unhandled request error");
        if (!res.headersSent) {
          res.writeHead(500);
          res.end();
        }
      });
    });
    const wss = new WebSocketServer({
      noServer: true,
      // Slightly larger messages still reach the handler, which answers with a reason (UTF-8 takes up to 4 bytes).
      maxPayload: env.MAX_WS_PAYLOAD_BYTES * 4,
      /**
       * P059 – perMessageDeflate: enable RFC 7692 permessage-deflate extension.
       *
       * Configuration rationale:
       *  - serverMaxWindowBits: 15 — maximum LZ77 sliding window (32 KB).
       *    The browser negotiates downwards automatically; using 15 maximises
       *    compression ratio for large canvas payloads (Fabric.js JSON is
       *    highly repetitive: repeated property names, coordinates, hex colors).
       *  - clientMaxWindowBits: 15 — request the same window from the client.
       *  - threshold: skip zlib for messages below this size (bytes).
       *    Tiny messages (heartbeat pong ~20 bytes, cursor ~100 bytes) incur
       *    50–100 µs of zlib overhead with negligible saving; skipping them
       *    reduces CPU pressure on busy servers.  Default: 1024 (1 KB).
       *    Configurable via WS_COMPRESSION_THRESHOLD env var.
       *
       * Memory implications:
       *  Each compressed connection requires ~128 KB for the zlib context.
       *  At 1000 concurrent clients: ~128 MB.
       *  At 5000+ clients: reduce zlibDeflateOptions.memLevel from 8 to 5–6
       *  (halves per-connection memory at ~5% compression ratio cost).
       *
       * Browser support: all modern browsers (Chrome, Firefox, Safari, Edge)
       * advertise permessage-deflate automatically; clients that do not support
       * it connect uncompressed without error.
       */
      perMessageDeflate: {
        serverMaxWindowBits: 15,
        clientMaxWindowBits: 15,
        threshold: env.WS_COMPRESSION_THRESHOLD,
      },
    });

    server.on("upgrade", (req: IncomingMessage, socket, head) => {
      // Without a listener, a connection lost during the checks below would end the process.
      socket.on("error", (err) => logger.warn({ err }, "ws: socket error during upgrade"));
      void (async () => {
        // Reject immediately if the Host header is absent – without it we cannot
        // construct a valid URL, and a missing Host is itself a malformed request.
        if (!req.headers.host) {
          logger.warn("ws: rejected upgrade – missing Host header");
          socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
          socket.destroy();
          return;
        }

        // Guard against a malformed URL that would cause URL() to throw.
        let reqUrl: URL;
        try {
          reqUrl = new URL(req.url ?? "/", `http://${req.headers.host}`);
        } catch {
          logger.warn({ url: req.url }, "ws: rejected upgrade – invalid request URL");
          socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
          socket.destroy();
          return;
        }

        if (reqUrl.pathname !== "/ws") {
          // In development the browser loads code changes through a socket of Next.js.
          const isPassedOn = dev && reqUrl.pathname.startsWith("/_next/") && nextUpgrades.emit("upgrade", req, socket, head);
          if (!isPassedOn) socket.destroy();
          return;
        }

        // P019 – reject upgrades from disallowed origins (CSWSH prevention).
        // Browsers always set Origin; server-side tools typically omit it (allowed).
        // Normalize the incoming header via new URL().origin to match the allow-list
        // (which was also normalized) and avoid false rejections from trailing slashes.
        const rawOrigin = req.headers["origin"];
        if (rawOrigin) {
          let normalizedOrigin: string;
          try {
            normalizedOrigin = new URL(rawOrigin).origin;
          } catch {
            normalizedOrigin = rawOrigin;
          }
          if (!ALLOWED_ORIGINS.has(normalizedOrigin)) {
            logger.warn({ origin: rawOrigin }, "ws: rejected upgrade from disallowed origin");
            socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
            socket.destroy();
            return;
          }
        }

        // P015 – check per-IP connection limit before accepting the upgrade
        const ip = clientIpFromConnection(req.socket.remoteAddress, req.headers["x-forwarded-for"]);
        const currentCount = connectionsPerIp.get(ip) ?? 0;
        if (currentCount >= MAX_CONNECTIONS_PER_IP) {
          // GAP-017 §4.3 – the connection-limiting logic above still uses the
          // full `ip`; only the logged value is pseudonymised.
          logger.warn({ ip: pseudonymizeIp(ip) }, "ws: connection limit reached, rejecting upgrade");
          socket.write("HTTP/1.1 429 Too Many Connections\r\n\r\n");
          socket.destroy();
          return;
        }

        // Resolve the authenticated user id from the NextAuth session cookie (may be null)
        const userId = await resolveUserId(req);

        wss.handleUpgrade(req, socket, head, (ws) => {
          const typedWs = ws as ClientState;
          typedWs._userId = userId;
          typedWs._ip = ip;
          // P091 – capture Cookie header here during the upgrade so the
          // connection handler can read the scope cookie without needing
          // the original IncomingMessage.
          typedWs._cookieHeader = req.headers.cookie ?? undefined;
          wss.emit("connection", ws, reqUrl);
        });
      })().catch((err: unknown) => {
        logger.error({ err }, "ws: unhandled upgrade error");
        socket.destroy(err instanceof Error ? err : new Error(String(err)));
      });
    });

    /**
     * Process a single validated WsMessage for a connected client.
     *
     * After the REST-based refactor, clients no longer send draw, draw-delta,
     * commit, branch-update, cursor, profile, object-lock, object-unlock,
     * follow-*, or view-sync messages over WebSocket.  Those events now arrive
     * via the respective POST API endpoints, which handle DB writes and call
     * broadcastToRoom() to push WS notifications to all room clients.
     *
     * The only inbound WS messages that remain are:
     *  - pong      – heartbeat echo (no relay needed)
     *  - fullsync-request – peer requests git state from another peer; relayed
     *  - fullsync  – peer-to-peer git state response; relayed to target
     */

    wss.on("connection", createWsConnectionHandler({
      logger, prisma, prismaRead: prismaReplicaRead, env, rooms, roomCache, roomCleanupTimers, connectionsPerIp, safeRoomId, safeName, safeColor,
      getRoom, dbEnsureRoom, sendTo, schedulePushPresence, dbLoadSnapshot, ROOM_CLEANUP_DELAY_MS, broadcastRoom,
    }));

    server.listen(port, host, () => {
      isReady = true; // P023 – mark server as ready to serve traffic
      logger.info({ host, port }, "SketchGit server listening");
    });

  // ─── Server-side heartbeat ─────────────────────────────────────────────────
  const pingInterval = setInterval(() => {
    for (const room of rooms.values()) {
      for (const clientState of room.values()) {
        sendTo(clientState, { type: "ping" });
      }
    }
    void recheckExpired({ rooms, sendTo, logger });
  }, PING_INTERVAL_MS);

  // ─── Graceful shutdown (P023) ──────────────────────────────────────────────
  const shutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    isReady = false; // stop accepting new traffic via /api/ready
    logger.info({ signal }, "Graceful shutdown initiated");

    // P043 – 0a. Notify connected clients that shutdown is imminent.
    wss.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        sendTo(ws as ClientState, {
          type: "shutdown-warning",
          remainingMs: SHUTDOWN_DRAIN_MS,
        } as unknown as WsMessage);
      }
    });

    // P043 – 0b. Wait for in-flight DB writes to complete (or timeout).
    const drainStart = Date.now();
    await waitForDrain(SHUTDOWN_DRAIN_MS);
    const drained = inFlightWrites === 0;
    logger.info(
      { drained, elapsedMs: Date.now() - drainStart, remaining: inFlightWrites },
      "shutdown: drain complete",
    );

    // 1. Send close frames to all connected WebSocket clients (code 1001 = Going Away)
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.close(1001, "Server is shutting down");
      }
    });

    // 2. Stop accepting new WebSocket upgrades and HTTP requests
    await Promise.all([
      new Promise<void>((resolve) => wss.close(() => resolve())),
      new Promise<void>((resolve) => server.close(() => resolve())),
    ]);

    // 3. Clear timers
    clearInterval(pingInterval);
    // P032 – stop pruning job
    if (pruneJobTimer) clearInterval(pruneJobTimer);
    // P094 – stop the digest job
    clearInterval(digestJobTimer);
    // P044 – cancel any pending presence-debounce timers so they don't fire
    // after the server has begun shutting down.
    presenceDebounceTimers.forEach((timer) => clearTimeout(timer));
    presenceDebounceTimers.clear();
    // P051 – cancel pending room-cleanup timers to prevent post-shutdown callbacks.
    if (roomCleanupTimers.size > 0) {
      logger.info({ timerCount: roomCleanupTimers.size }, "shutdown: clearing room cleanup timers");
      roomCleanupTimers.forEach((t) => clearTimeout(t));
      roomCleanupTimers.clear();
    }

    // 4. P012: Disconnect from Redis before the DB to avoid losing in-flight publishes
    if (redisPub || redisSub) {
      // P035: Remove this instance's presence entries from all presence hashes
      // so that clients on other instances don't see stale data after shutdown.
      if (redisPub && redisReady && rooms.size > 0) {
        try {
          const pipeline = redisPub.pipeline();
          for (const roomId of rooms.keys()) {
            pipeline.hdel(`${REDIS_PRESENCE_PREFIX}${roomId}`, SERVER_INSTANCE_ID);
          }
          await pipeline.exec();
        } catch (err) {
          logger.warn({ err }, "redis: failed to clean up presence hashes on shutdown");
        }
      }
      await Promise.all([
        redisPub?.quit().catch(() => {}),
        redisSub?.quit().catch(() => {}),
      ]);
      redisReady = false;
      logger.info("redis: connections closed");
    }

    // 5. Disconnect from the database
    await prisma.$disconnect();
    // P088 – only disconnect the replica client separately when it's a
    // distinct instance (no replica configured means prismaReplica === prisma,
    // already disconnected above).
    if (prismaReplica !== prisma) await prismaReplica.$disconnect();

    // 6. P061 – flush any pending OpenTelemetry spans/metrics before exit.
    await shutdownTelemetry();

    logger.info("Graceful shutdown complete");
    process.exit(0);
  };

  // Force-exit if graceful shutdown takes longer than 10 seconds.
  // Exit code 2 differentiates a timeout from a clean (0) or error (1) shutdown.
  const registerShutdown = (signal: string) => {
    process.once(signal, () => {
      setTimeout(() => {
        logger.error("Graceful shutdown timed out; forcing exit with code 2");
        process.exit(2);
      }, 10_000).unref();
      void shutdown(signal);
    });
  };
  registerShutdown("SIGTERM");
  registerShutdown("SIGINT");
})
.catch((err: unknown) => {
  console.error("server: startup failed", err);
  process.exit(1);
});

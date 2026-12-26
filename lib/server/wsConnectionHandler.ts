import { WebSocket } from "ws";
import { randomUUID } from "node:crypto";
import type pino from "pino";
import type { PrismaClient } from "@prisma/client";
import { trace } from "@opentelemetry/api";
import { wsMessageCounter } from "./metrics.js";

import type { Env } from "../env.js";
import { loadRoomSnapshot, resolveRoomId, appendRoomEvent, type ClientRole } from "../db/roomRepository.js";
import type { WsMessage } from "../sketchgit/types.js";
import type { RoomSnapshot } from "../db/dbLoadSnapshot.js";

import { parseCookies } from "./cookieHelpers.js";
import { getVisibleShas } from "../db/visibleCommits.js";
import { resolveAccess, type AccessScope, type RoomAccess } from "./roomAccess.js";
import { InboundWsMessageSchema } from "../api/wsSchemas.js";
import { maySendState, scopeSnapshot } from "./wsScope.js";

/** Clients send one message at a time; the array form exists for short bursts after a reconnect. */
const MAX_MESSAGES_PER_FRAME = 50;

export type ClientState = WebSocket & AccessScope & {
  clientId: string;
  roomId: string;
  userId: string | null;
  role: ClientRole;
  displayName: string;
  displayColor: string;
  currentBranch: string;
  currentHeadSha: string | null;
  /** The share link the client joined through, and when it ends. */
  linkId: string | null;
  accessExpiresAt: Date | null;
  _userId?: string | null;
  _ip: string;
  _cookieHeader?: string | undefined;
};

export interface ConnectionHandlerDeps {
  logger: pino.Logger;
  prisma: PrismaClient;
  /** P088 – read-routed client (replica when configured, else same as `prisma`). */
  prismaRead: PrismaClient;
  env: Env;
  rooms: Map<string, Map<string, ClientState>>;
  roomCache: { get: (roomId: string) => RoomSnapshot | undefined; set: (roomId: string, snapshot: RoomSnapshot) => void };
  roomCleanupTimers: Map<string, ReturnType<typeof setTimeout>>;
  connectionsPerIp: Map<string, number>;
  safeRoomId: (value: string | null) => string;
  safeName: (value: string | null) => string;
  safeColor: (value: string | null) => string;
  getRoom: (roomId: string) => Map<string, ClientState>;
  dbEnsureRoom: (roomId: string, ownerId: string | null) => Promise<void>;
  sendTo: (ws: ClientState, payload: WsMessage) => void;
  schedulePushPresence: (roomId: string) => void;
  dbLoadSnapshot: (roomId: string, prisma: PrismaClient, logger: pino.Logger) => Promise<RoomSnapshot | null>;
  ROOM_CLEANUP_DELAY_MS: number;
  broadcastRoom: (roomId: string, payload: WsMessage, excludeClientId?: string | null) => void;
}

export function createWsConnectionHandler(deps: ConnectionHandlerDeps) {
  return (ws: WebSocket, reqUrl: URL) => {
    void (async () => {
      try {
        await processConnection(ws as ClientState, reqUrl, deps);
      } catch (err: unknown) {
        deps.logger.error({ err }, `ws:connection: unhandled error`);
      }
    })();
  };
}

/** Counts the checks of whole rooms, so that somebody who joins during one is checked again. */
let roomChecks = 0;

function accessOf(client: ClientState, roomId: string): Promise<RoomAccess> {
  const cookies = parseCookies(client._cookieHeader);
  return resolveAccess(roomId, client.userId, (name) => cookies[name]);
}

async function authorizeClient(client: ClientState, roomId: string): Promise<RoomAccess> {
  let checks: number;
  let access: RoomAccess;
  do {
    checks = roomChecks;
    access = await accessOf(client, roomId);
  } while (checks !== roomChecks);
  if (!access.allowed) return access;

  const { role, linkId, expiresAt, shareScope, allowedBranches, allowedCommitSha } = access;
  Object.assign(client, { role, linkId, accessExpiresAt: expiresAt, shareScope, allowedBranches, allowedCommitSha });
  if (allowedBranches?.[0]) client.currentBranch = allowedBranches[0];
  return access;
}

type RecheckDeps = Pick<ConnectionHandlerDeps, "rooms" | "sendTo" | "logger">;

function refuseClient(client: ClientState, reason: string, { sendTo }: Pick<RecheckDeps, "sendTo">): void {
  sendTo(client, { type: "error", code: "ACCESS_DENIED", reason } as unknown as WsMessage);
  client.close(1008, "Access denied");
}

async function recheckClient(client: ClientState, roomId: string, deps: RecheckDeps): Promise<void> {
  let access: RoomAccess;
  try {
    access = await accessOf(client, roomId);
  } catch (err: unknown) {
    deps.logger.error({ err, roomId }, "ws: access could not be checked");
    client.close(1013, "Try again later"); // The client connects again, which checks its access.
    return;
  }
  if (!access.allowed) {
    refuseClient(client, access.reason, deps);
  } else if (access.linkId !== client.linkId) {
    client.close(1012, "Access changed"); // It connects again and gets the part of the room it may see now.
  } else if (access.role !== client.role) {
    client.role = access.role;
    deps.sendTo(client, { type: "role-update", role: access.role } as unknown as WsMessage);
  }
}

/** Check again who may be in the room, after its settings or share links have changed. */
export async function recheckRoom(roomId: string, deps: RecheckDeps): Promise<void> {
  roomChecks++;
  const clients = [...(deps.rooms.get(roomId)?.values() ?? [])];
  await Promise.all(clients.map((client) => recheckClient(client, roomId, deps)));
}

/** Check the guests again whose share link has expired by now. */
export async function recheckExpired(deps: RecheckDeps): Promise<void> {
  const now = new Date();
  const checks = [...deps.rooms].flatMap(([roomId, clients]) =>
    [...clients.values()]
      .filter(({ accessExpiresAt }) => accessExpiresAt && accessExpiresAt <= now)
      .map((client) => recheckClient(client, roomId, deps)));
  await Promise.all(checks);
}

const wsTracer = trace.getTracer("sketchgit-ws");

export async function handleWsMessage(client: ClientState, message: WsMessage, roomId: string, clientId: string, logger: pino.Logger, sendTo: (ws: ClientState, payload: WsMessage) => void, broadcastRoom: (roomId: string, payload: WsMessage, excludeClientId?: string | null) => void): Promise<void> {
  wsMessageCounter.add(1, { type: message.type });
  return wsTracer.startActiveSpan(`ws.message.${message.type}`, async (span) => {
    try {
      if (message.type === "ping" || message.type === "pong") return;
      if (client.shareScope === "COMMIT") {
        if (message.type !== "fullsync-request") { sendTo(client, { type: "error", code: "SHARE_LINK_FORBIDDEN", detail: "Share link grants read-only commit access" } as unknown as WsMessage); return; }
      }
      if (message.type === "fullsync-request" || message.type === "fullsync") {
        // Clients with limited access got their part of the state from the server when they joined.
        const isAllowed = message.type === "fullsync" ? maySendState(client) : client.shareScope === null || client.shareScope === "ROOM";
        if (!isAllowed) return;
        const relay: WsMessage = { ...message, senderId: client.clientId, senderName: client.displayName, senderColor: client.displayColor, roomId };
        broadcastRoom(roomId, relay, client.clientId); return;
      }
      logger.warn({ clientId, roomId, type: message.type }, "ws: ignoring legacy inbound message (use REST API)");
    } finally {
      span.end();
    }
  });
}

async function processConnection(client: ClientState, reqUrl: URL, deps: ConnectionHandlerDeps) {
  const { logger, safeRoomId, safeName, safeColor } = deps;
  // `ws` reports protocol violations and lost connections as an "error" event,
  // which ends the process when nobody listens. "close" always follows.
  client.on("error", (err: unknown) => logger.warn({ err }, "ws: connection error"));
  const rawRoom = reqUrl.searchParams.get("room");
  const roomId = (rawRoom ? await resolveRoomId(rawRoom) : null) ?? safeRoomId(rawRoom);
  const clientId = randomUUID().slice(0, 8);
  const connectionStartMs = Date.now();

  client.clientId = clientId; client.roomId = roomId; client.userId = client._userId ?? null;
  client.displayName = safeName(reqUrl.searchParams.get("name")); client.displayColor = safeColor(reqUrl.searchParams.get("color"));
  client.currentBranch = 'main'; client.currentHeadSha = null;

  const access = await authorizeClient(client, roomId);
  if (!access.allowed) {
    logger.warn({ roomId, userId: client.userId, reason: access.reason }, "ws: access denied");
    refuseClient(client, access.reason, deps); return;
  }
  // The client may have gone while its access was checked; "close" has fired by then.
  if (client.readyState === WebSocket.CLOSING || client.readyState === WebSocket.CLOSED) return;

  if (!registerClient(client, roomId, clientId, deps)) return;
  // Listen before anything else is awaited, so that no message or close is missed.
  listenToClient(client, roomId, clientId, connectionStartMs, deps);
  await deps.dbEnsureRoom(roomId, client.userId);
  await welcomeClient(client, roomId, clientId, deps);
}

async function welcomeClient(client: ClientState, roomId: string, clientId: string, deps: ConnectionHandlerDeps) {
  deps.logger.info({ clientId, roomId, userId: client.userId ?? null }, "ws: client connected");
  void appendRoomEvent(roomId, "MEMBER_JOIN", client.userId, { displayName: client.displayName }).catch((err: unknown) => deps.logger.warn({ err }, "events: failed to append MEMBER_JOIN"));

  // P091 – include the client's own role so the UI can restrict itself
  // (e.g. disable drawing tools for VIEWER) rather than relying solely on
  // the server silently rejecting unauthorized draw/commit attempts.
  deps.sendTo(client, { type: "welcome", roomId, clientId, role: client.role } as unknown as WsMessage);
  deps.schedulePushPresence(roomId);

  // The cache holds the latest commits of the whole room, which need not include those of a shared branch.
  const shas = await getVisibleShas(roomId, client);
  let snapshot: RoomSnapshot | undefined | null = shas ? await loadRoomSnapshot(roomId, { shas }) : deps.roomCache.get(roomId);
  if (!snapshot && !shas) { snapshot = await deps.dbLoadSnapshot(roomId, deps.prismaRead, deps.logger); if (snapshot) deps.roomCache.set(roomId, snapshot); }
  if (snapshot) {
    const { commits, branches, HEAD, detached } = scopeSnapshot(client, snapshot);
    deps.sendTo(client, { type: "fullsync", targetId: clientId, commits, branches, HEAD, detached } as unknown as WsMessage);
  }
}

function listenToClient(client: ClientState, roomId: string, clientId: string, connectionStartMs: number, deps: ConnectionHandlerDeps) {
  client.on("message", (raw: unknown) => {
    void (async () => {
      try {
        const rawStr = String(raw);
        if (rawStr.length > deps.env.MAX_WS_PAYLOAD_BYTES) { deps.logger.warn({ clientId, roomId, size: rawStr.length }, "ws: message exceeds size limit"); deps.sendTo(client, { type: "error", code: "PAYLOAD_TOO_LARGE" } as unknown as WsMessage); client.close(1009, "Message too large"); return; }
        const parsed = JSON.parse(rawStr);
        const messages: unknown[] = Array.isArray(parsed) ? parsed.slice(0, MAX_MESSAGES_PER_FRAME) : [parsed];
        await Promise.all(messages.map(async (msg) => {
          const validated = InboundWsMessageSchema.safeParse(msg);
          if (!validated.success) { deps.logger.warn({ clientId, roomId, errors: validated.error.issues }, "ws: invalid message schema"); deps.sendTo(client, { type: "error", code: "INVALID_PAYLOAD" } as unknown as WsMessage); return; }
          await handleWsMessage(client, validated.data as unknown as WsMessage, roomId, clientId, deps.logger, deps.sendTo, deps.broadcastRoom);
        }));
      } catch (err: unknown) { deps.logger.error({ err }, `ws:message: unhandled error`); }
    })();
  });

  client.on("close", () => {
    deps.logger.info({ clientId, roomId }, "ws: client disconnected");
    void appendRoomEvent(roomId, "MEMBER_LEAVE", client.userId, { displayName: client.displayName, durationMs: Date.now() - connectionStartMs }).catch((err: unknown) => deps.logger.warn({ err }, "events: failed to append MEMBER_LEAVE"));
    const ip = client._ip ?? "unknown";
    const remaining = (deps.connectionsPerIp.get(ip) ?? 1) - 1;
    remaining > 0 ? deps.connectionsPerIp.set(ip, remaining) : deps.connectionsPerIp.delete(ip);
    const currentRoom = deps.rooms.get(roomId);
    if (!currentRoom) return;
    currentRoom.delete(clientId);
    if (currentRoom.size === 0) {
      const timer = setTimeout(() => { if (deps.rooms.get(roomId)?.size === 0) deps.rooms.delete(roomId); deps.roomCleanupTimers.delete(roomId); }, deps.ROOM_CLEANUP_DELAY_MS);
      timer.unref(); deps.roomCleanupTimers.set(roomId, timer); return;
    }
    deps.schedulePushPresence(roomId); deps.broadcastRoom(roomId, { type: "user-left", clientId } as unknown as WsMessage, clientId);
  });
}

/** Adds the client to the room. Returns false, and closes the connection, when the room is full. */
function registerClient(client: ClientState, roomId: string, clientId: string, deps: ConnectionHandlerDeps): boolean {
  const existingRoom = deps.rooms.get(roomId);
  if (existingRoom && existingRoom.size >= deps.env.MAX_CLIENTS_PER_ROOM) {
    deps.logger.warn({ roomId, currentSize: existingRoom.size, limit: deps.env.MAX_CLIENTS_PER_ROOM }, "ws: room at capacity, rejecting new connection");
    deps.sendTo(client, { type: "error", code: "ROOM_FULL", message: "This room is at capacity." } as unknown as WsMessage);
    client.close(1008, "Room at capacity"); return false;
  }
  const ip = client._ip ?? "unknown"; deps.connectionsPerIp.set(ip, (deps.connectionsPerIp.get(ip) ?? 0) + 1);
  const room = deps.getRoom(roomId); room.set(clientId, client);
  if (deps.roomCleanupTimers.has(roomId)) { clearTimeout(deps.roomCleanupTimers.get(roomId)!); deps.roomCleanupTimers.delete(roomId); }
  return true;
}

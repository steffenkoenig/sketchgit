/**
 * wsRoomBroadcaster – shared singleton that allows Next.js API route handlers
 * to broadcast WebSocket messages to connected room clients.
 *
 * server.ts (which holds the WebSocket server and the rooms Map) and the
 * Next.js API routes run in the same Node.js process, but not in the same
 * module graph: Next.js bundles the routes, with their own copy of this module.
 * The registry therefore lives on `globalThis`. server.ts calls
 * `initRoomBroadcaster()` once during startup; API routes then call
 * `broadcastToRoom()` freely.
 *
 * When the broadcaster has not been initialised (e.g. in unit tests) the
 * functions are no-ops so routes remain testable without a live WS server.
 */

import type { WsMessage } from "../sketchgit/types";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface WsClientStateUpdate {
  displayName?: string;
  displayColor?: string;
  currentBranch?: string;
  currentHeadSha?: string | null;
}

export interface RoomBroadcasterHandlers {
  /** Broadcast a WS message to all clients in a room, optionally excluding one. */
  broadcast: (
    roomId: string,
    message: WsMessage,
    excludeClientId?: string | null,
  ) => void;
  /**
   * Update the in-memory WS client state (display name, color, branch, headSha).
   * Needed so presence broadcasts after a REST profile/branch update reflect the
   * new values. `linkId` is the share link the request came through, if any:
   * guests of a link change only clients that joined through it.
   */
  updateClient: (
    roomId: string,
    clientId: string,
    updates: WsClientStateUpdate,
    linkId: string | null,
  ) => void;
  /** Schedule a debounced presence broadcast for the room. */
  schedulePresence: (roomId: string) => void;
  /**
   * P091 – Update the in-memory role for every connected client belonging to
   * `userId` in `roomId` (a user may have more than one open tab/connection),
   * and send each of them a `role-update` message. Updating the in-memory
   * role — not just notifying the client — matters: it's what the existing
   * WS-level enforcement (P034) checks on every subsequent draw/commit
   * attempt from that connection.
   */
  updateClientRole: (roomId: string, userId: string, role: string) => void;
}

// ─── Process-wide registry ────────────────────────────────────────────────────

const registry = globalThis as typeof globalThis & { __sketchgitRoomBroadcaster?: RoomBroadcasterHandlers };

/**
 * Register the broadcast handlers.  Called once from server.ts after the
 * WebSocket server and rooms Map are initialised.
 */
export function initRoomBroadcaster(handlers: RoomBroadcasterHandlers): void {
  registry.__sketchgitRoomBroadcaster = handlers;
}

/**
 * Broadcast a WebSocket message to all clients in a room.
 * `excludeClientId` – if supplied, the client with this ID is skipped
 * (prevents the originating client from echoing its own message back).
 */
export function broadcastToRoom(
  roomId: string,
  message: WsMessage,
  excludeClientId?: string | null,
): void {
  registry.__sketchgitRoomBroadcaster?.broadcast(roomId, message, excludeClientId);
}

/**
 * Update in-memory state for a specific WS client.
 * Call this before `schedulePresenceBroadcast` so the next presence push
 * reflects the updated display name, color, or branch.
 */
export function updateWsClientState(
  roomId: string,
  clientId: string,
  updates: WsClientStateUpdate,
  linkId: string | null = null,
): void {
  registry.__sketchgitRoomBroadcaster?.updateClient(roomId, clientId, updates, linkId);
}

/** Schedule a debounced presence broadcast for a room. */
export function schedulePresenceBroadcast(roomId: string): void {
  registry.__sketchgitRoomBroadcaster?.schedulePresence(roomId);
}

/** P091 – Update a user's in-memory role and notify their connected client(s). */
export function updateClientRole(roomId: string, userId: string, role: string): void {
  registry.__sketchgitRoomBroadcaster?.updateClientRole(roomId, userId, role);
}

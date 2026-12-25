/**
 * wsClient – resilient WebSocket wrapper with automatic reconnection (P004).
 *
 * Features:
 *  - Exponential backoff with ±20 % jitter (1 s base → 30 s cap).
 *  - Up to 10 reconnection attempts, then surfaces a persistent error.
 *  - `onerror` handler (logs; actual reconnect is scheduled by `onclose`).
 *  - Outgoing message queue: messages sent while offline are buffered and
 *    flushed in-order on the next successful connection.
 *  - Heartbeat / keep-alive: if no message arrives within 35 seconds the
 *    connection is proactively closed so `onclose` triggers a reconnect.
 *    The server sends a `ping` every 25 seconds; the client responds with
 *    `pong`.  Stale TCP connections (zombie sockets) are caught this way.
 *  - Connection status events drive the UI badge without coupling to React.
 *  - P073: `sendBatched()` coalesces high-frequency messages into a single
 *    WebSocket frame per microtask tick to reduce TCP overhead.
 */

import { ConnectionStatus, WsMessage } from '../types';
import { showToast } from '../ui/toast';
import { logger } from '../logger';
import { PollingFallback } from './pollingFallback';

// ─── Narrow type for commit messages ─────────────────────────────────────────

interface CommitWsMessage extends WsMessage {
  readonly type: 'commit';
  sha: string;
  commit: unknown;
}

function isCommitMessage(data: WsMessage): data is CommitWsMessage {
  return (
    data.type === 'commit' &&
    typeof (data as CommitWsMessage).sha === 'string' &&
    (data as CommitWsMessage).commit !== undefined
  );
}

// ─── Reconnect configuration ─────────────────────────────────────────────────

const MAX_RETRIES = 10;
const BASE_DELAY_MS = 1_000;
const MAX_DELAY_MS = 30_000;
const BACKOFF_FACTOR = 2;
const HEARTBEAT_TIMEOUT_MS = 35_000; // close if no message in 35 s

// ─── WsClient ────────────────────────────────────────────────────────────────

export class WsClient {
  // ── Connection state ──────────────────────────────────────────────────────
  private socket: WebSocket | null = null;
  private roomId = 'default';
  private myName = 'User';
  private myColor = '#7c6eff';

  // ── Reconnection state ────────────────────────────────────────────────────
  private retryCount = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false; // true when disconnect() is called

  // ── Polling fallback (REST-based degraded mode) ───────────────────────────
  private polling: PollingFallback | null = null;

  // ── Public getters for identity fields ───────────────────────────────────
  get name(): string { return this.myName; }
  get color(): string { return this.myColor; }

  /** Change the name and colour used from now on, including for the next connection. */
  setIdentity(name: string, color: string): void {
    this.myName = name;
    this.myColor = color;
  }

  // ── Heartbeat state ───────────────────────────────────────────────────────
  private heartbeatTimer: ReturnType<typeof setTimeout> | null = null;

  // ── Outgoing message queue ────────────────────────────────────────────────
  private messageQueue: string[] = [];

  // ── P073: Outbound message batch ──────────────────────────────────────────
  private pendingBatch: WsMessage[] = [];
  private batchFlushScheduled = false;

  // ── Public callbacks ──────────────────────────────────────────────────────
  onMessage: ((data: WsMessage) => void) | null = null;
  onStatusChange: ((status: ConnectionStatus) => void) | null = null;
  onClientId: ((id: string) => void) | null = null;
  /**
   * P093 – fired when the server rejects the connection with a specific
   * reason (e.g. "PASSWORD_REQUIRED"). Passes the roomId this connection
   * attempt was actually for — not `CollaborationManager.currentRoomId`,
   * which is only updated on a successful `welcome` and would still be
   * stale (or the previous room's id) at the moment a connection is denied.
   */
  onAccessDenied: ((reason: string, roomId: string) => void) | null = null;

  // ─── Public API ───────────────────────────────────────────────────────────

  /** Open (or switch to) a room connection. Safe to call multiple times. */
  connect(roomId: string, myName: string, myColor: string): void {
    if (this.socket) {
      const old = this.socket;
      this.socket = null;
      this.intentionalClose = true;
      // Silence all further events from the old socket before closing it.
      // Without this, the async close event fires after intentionalClose is reset
      // to false (line 98), bypassing the guard in the close handler and
      // triggering a spurious reconnect that corrupts the new connection.
      (old as unknown as { dispatchEvent: () => boolean }).dispatchEvent = () => false;
      try { old.close(1000, 'room-switch'); } catch { /* ignore */ }
    }
    this.roomId = roomId;
    this.myName = myName;
    this.myColor = myColor;
    this.retryCount = 0;
    this.intentionalClose = false;
    // Stop polling – WS is about to (re)connect.
    this._stopPolling();
    this._openSocket();
  }

  /**
   * P093 – Re-attempts the connection with the same room/name/color as the
   * last `connect()` call. Used after the user resolves whatever caused an
   * `onAccessDenied` callback (e.g. just entered the correct room password).
   */
  retryConnect(): void {
    this.connect(this.roomId, this.myName, this.myColor);
  }

  /** Close the connection cleanly – no reconnect will be attempted. */
  disconnect(): void {
    this.intentionalClose = true;
    this._stopPolling();
    this._clearTimers();
    if (this.socket) {
      try { this.socket.close(); } catch { /* ignore */ }
      this.socket = null;
    }
    this._setStatus('offline');
  }

  /**
   * Send a message to the server.
   * When polling fallback is active, commit messages are persisted via REST
   * instead of being queued for a WS connection that will not come back.
   * All other messages are still queued (they will send if WS reconnects).
   */
  send(data: WsMessage): void {
    // Route commit writes to REST when in polling fallback mode.
    if (this.polling?.isActive() && isCommitMessage(data)) {
      void this.polling.postCommit(data.sha, data.commit);
      return;
    }
    const json = JSON.stringify(data);
    if (this.socket?.readyState === WebSocket.OPEN) {
      try { this.socket.send(json); } catch { /* ignore */ }
    } else {
      this.messageQueue.push(json);
    }
  }

  /**
   * P073 – Enqueue a message in the outgoing batch.
   *
   * Messages enqueued within the same JavaScript microtask queue flush are
   * coalesced and sent as a single WebSocket frame (JSON array `WsMessage[]`).
   * This reduces TCP overhead for high-frequency message pairs such as a
   * `cursor` update immediately followed by a `draw-delta`.
   *
   * Use this for high-frequency data messages.
   * Use `send()` directly for control messages (pong, disconnect) that must
   * not be deferred.
   */
  sendBatched(data: WsMessage): void {
    if (this.socket?.readyState !== WebSocket.OPEN) {
      // Fall back to the individual queue if not connected.
      this.send(data);
      return;
    }
    this.pendingBatch.push(data);
    if (!this.batchFlushScheduled) {
      this.batchFlushScheduled = true;
      queueMicrotask(() => this._flushBatch());
    }
  }

  private _flushBatch(): void {
    this.batchFlushScheduled = false;
    if (this.pendingBatch.length === 0) return;
    const messages = this.pendingBatch.splice(0);
    if (messages.length === 1) {
      // Single message: send unwrapped to avoid unnecessary array overhead.
      try { this.socket?.send(JSON.stringify(messages[0])); } catch { /* ignore */ }
    } else {
      // Multiple messages: send as JSON array so the server can unwrap them.
      try { this.socket?.send(JSON.stringify(messages)); } catch { /* ignore */ }
    }
  }

  isConnected(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  isPolling(): boolean {
    return this.polling?.isActive() ?? false;
  }

  /**
   * Start the REST polling fallback.  Called by CollaborationManager when the
   * WS connection has permanently failed (max retries exceeded).
   *
   * @param knownShas – SHAs already in the local git model; prevents re-dispatching
   *                    commits the client already has on the first poll.
   */
  startPolling(knownShas: Set<string>): void {
    if (this.polling?.isActive()) return; // already polling
    this.polling = new PollingFallback(this.roomId, (msg) => this.onMessage?.(msg));
    this.polling.start(knownShas);
  }

  /** Stop the REST polling fallback. Called when WS is about to reconnect. */
  stopPolling(): void {
    this._stopPolling();
  }

  // ─── Internal helpers ─────────────────────────────────────────────────────

  private _buildUrl(): string {
    const name = encodeURIComponent(this.myName || 'User');
    const color = encodeURIComponent(this.myColor || '#7c6eff');
    // NEXT_PUBLIC_WS_URL overrides the default same-host WebSocket endpoint.
    // Set this when the WebSocket server is hosted separately from the Next.js
    // app (e.g. on Railway/Render/Fly.io while the frontend is on Vercel).
    // This variable is substituted at build time by the Next.js bundler
    // (NEXT_PUBLIC_* prefix), not looked up at runtime.
    // Example: NEXT_PUBLIC_WS_URL=wss://my-ws-server.railway.app/ws
    const base =
      globalThis.process?.env?.NEXT_PUBLIC_WS_URL ??
      `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`;
    return `${base}?room=${encodeURIComponent(this.roomId)}&name=${name}&color=${color}`;
  }

  private _openSocket(): void {
    this._clearTimers();
    this._setStatus(this.retryCount === 0 ? 'connecting' : 'reconnecting');

    const ws = new WebSocket(this._buildUrl());
    this.socket = ws;

    ws.addEventListener('open', () => {
      this.retryCount = 0;
      this.intentionalClose = false;
      this._setStatus('connected');
      this._resetHeartbeat();
      document.getElementById('liveInd')?.style.setProperty('display', 'block');

      // Flush queued messages
      while (this.messageQueue.length > 0) {
        const msg = this.messageQueue.shift()!;
        try { ws.send(msg); } catch { /* ignore */ }
      }
    });

    ws.addEventListener('message', (ev) => {
      this._resetHeartbeat();
      let data: WsMessage;
      try { data = JSON.parse(ev.data as string) as WsMessage; } catch { return; }

      // Heartbeat protocol: respond to server pings
      if (data.type === 'ping') {
        this.send({ type: 'pong' });
        return;
      }

      // P043 – server is about to restart; surface a brief informational toast.
      if (data.type === 'shutdown-warning') {
        showToast('🔄 Server restarting, reconnecting shortly…');
        return;
      }

      // P069 – room is at capacity; show error and suppress reconnect.
      if (data.type === 'error' && (data as WsMessage & { code?: string }).code === 'ROOM_FULL') {
        showToast('⚠ This room is full. Please try a different room.', true);
        this.intentionalClose = true;
        return;
      }

      // P093 – access denied (e.g. password-protected room); suppress the
      // default reconnect loop (retrying with the same credentials would
      // just fail the same way) and let the app layer prompt for whatever's
      // missing. retryConnect() re-attempts once that's resolved.
      if (data.type === 'error' && (data as WsMessage & { code?: string }).code === 'ACCESS_DENIED') {
        this.intentionalClose = true;
        const reason = (data as WsMessage & { reason?: string }).reason ?? 'UNKNOWN';
        this.onAccessDenied?.(reason, this.roomId);
        return;
      }

      this.onMessage?.(data);
    });

    ws.addEventListener('error', (ev: Event) => {
      // onerror is always followed by onclose; log and let onclose handle retry
      const event = ev as ErrorEvent;
      const fields: Record<string, unknown> = {};
      if (event.message) fields.message = event.message;
      if (event.error instanceof Error) fields.error = event.error.message;
      logger.warn(fields, '[WsClient] WebSocket error – will retry on close');
    });

    ws.addEventListener('close', (ev) => {
      this._clearHeartbeat();
      if (typeof document !== 'undefined') {
        document.getElementById('liveInd')?.style.setProperty('display', 'none');
      }

      if (this.intentionalClose) return; // clean disconnect, do not retry

      this._scheduleReconnect(ev.code);
    });
  }

  private _scheduleReconnect(closeCode: number): void {
    if (this.retryCount >= MAX_RETRIES) {
      this._setStatus('offline');
      showToast('🔴 Connection lost. Please refresh.', true);
      const peerStatus = document.getElementById('peerStatus');
      if (peerStatus) {
        peerStatus.textContent = '🔴 Offline — refresh to reconnect';
        peerStatus.className = 'peer-status err';
      }
      return;
    }

    this.retryCount += 1;
    this._setStatus('reconnecting');

    // Exponential backoff with ±20 % jitter
    const base = Math.min(BASE_DELAY_MS * BACKOFF_FACTOR ** (this.retryCount - 1), MAX_DELAY_MS);
    const secureRandomArray = new Uint32Array(1);
    crypto.getRandomValues(secureRandomArray);
    const secureRandomFloat = secureRandomArray[0] / (0xffffffff + 1);
    const jitter = base * 0.2 * (secureRandomFloat * 2 - 1);
    const delay = Math.round(base + jitter);

    const peerStatus = document.getElementById('peerStatus');
    if (peerStatus) {
      peerStatus.textContent = `🟡 Reconnecting (${this.retryCount}/${MAX_RETRIES})…`;
      peerStatus.className = 'peer-status reconnecting';
    }

    if (closeCode !== 1000 && closeCode !== 1001) {
      // Non-clean close (e.g. 1006 = abnormal) — show toast on first retry
      if (this.retryCount === 1) {
        showToast(`🟡 Disconnected — reconnecting…`);
      }
    }

    this.reconnectTimer = setTimeout(() => this._openSocket(), delay);
  }

  private _resetHeartbeat(): void {
    this._clearHeartbeat();
    this.heartbeatTimer = setTimeout(() => {
      // No message received in HEARTBEAT_TIMEOUT_MS — assume zombie connection
      logger.warn('[WsClient] Heartbeat timeout — closing socket');
      try { this.socket?.close(); } catch { /* ignore */ }
    }, HEARTBEAT_TIMEOUT_MS);
  }

  private _clearHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private _clearTimers(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this._clearHeartbeat();
  }

  private _stopPolling(): void {
    this.polling?.stop();
    this.polling = null;
  }

  private _setStatus(status: ConnectionStatus): void {
    this.onStatusChange?.(status);
  }
}

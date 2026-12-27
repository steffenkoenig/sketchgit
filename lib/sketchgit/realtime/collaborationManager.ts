/**
 * collaborationManager – routes WebSocket messages to the right subsystems
 * and manages cursor rendering and presence UI.
 */

import { WsMessage, PresenceClient } from '../types';
import { WsClient } from './wsClient';
import { showToast } from '../ui/toast';
import { layerOrderChanged } from '../git/canvasDelta';
import { buildsOn } from '../git/mergeEngine';
import type { Commit } from '../types';
import type { BranchHead } from '../git/incomingCommit';
import { logger } from '../logger';
import { COMMENTS_CHANGED } from '../comments';
import { enqueueAction, type OfflineActionPath } from '../offline/offlineDb';
import { isOnline } from '../offline/networkStatus';
import { drainOfflineQueue } from '../offline/offlineSync';
import deepEqual from 'fast-deep-equal';

/** REST event paths queued for offline replay (P092) when the client is offline. */
const OFFLINE_QUEUEABLE_PATHS = new Set<OfflineActionPath>(['draw', 'commits']);

// ─── Throttle constants (P006) ────────────────────────────────────────────────

/** Max cursor broadcast frequency: 10 updates / second = 100 ms minimum interval. */
const CURSOR_THROTTLE_MS = 100;

/** Max draw-delta broadcast frequency during active drawing: ~10 frames / second. */
const DRAW_THROTTLE_MS = 100;

// ─── Callbacks injected by the orchestrator ───────────────────────────────────

export interface CollabCallbacks {
  getCanvasData: () => string;
  loadCanvasData: (data: string) => void;
  renderTimeline: () => void;
  updateUI: () => void;
  /** Return current git state snapshot for fullsync-request replies. */
  getGitState: () => { commits: Record<string, unknown>; branches: Record<string, string>; HEAD: string; detached: string | null };
  /** Apply a fullsync payload from another peer or the server. */
  applyGitState: (state: { commits: Record<string, unknown>; branches: Record<string, string>; HEAD: string; detached: string | null }) => void;
  /**
   * Called for a commit of a peer that we don't have yet.
   * @param isLive – true when the drawing itself is kept in sync by the live connection.
   */
  receiveCommit: (sha: string, commit: unknown, isLive: boolean) => void;
  /**
   * P053 – Apply a branch pointer update received from a peer (rollback relay).
   * Only called when `isRollback` is true in the branch-update message.
   */
  applyBranchUpdate: (branch: string, headSha: string, isLive: boolean) => void;
  /** Called when a peer has deleted a branch. */
  applyBranchDeletion?: (branch: string) => void;
  /** Called when this client's commit was saved, but somebody else had moved the branch on before. */
  combineWithRoom?: (sha: string, head: BranchHead, isLive: boolean) => void;
  /** P067 – Apply a remote object lock (visual indicator). */
  applyRemoteLock?: (clientId: string, objectIds: string[], color: string) => void;
  /** P067 – Clear a remote object lock. */
  clearRemoteLock?: (clientId: string) => void;
  /** P080 – Apply a remote viewport transform (presenter follow mode). */
  applyViewport?: (vpt: [number, number, number, number, number, number]) => void;
  /** P080 – Return the current local canvas viewport for broadcasting. */
  getViewport?: () => [number, number, number, number, number, number];
  /** Called once the welcome handshake confirms the room ID. Used to persist the last-visited room. */
  onRoomJoined?: (roomId: string) => void;
  /**
   * P091 – Called with the client's own room role on connect (welcome) and
   * whenever it changes at runtime (role-update, e.g. an owner just changed
   * it). Used to restrict the UI for VIEWER role (read-only mode).
   */
  /** The room's history has arrived and is shown. */
  onRoomLoaded?: (roomId: string) => void;
  onRoleChanged?: (role: string) => void;
  /**
   * P092 – Called whenever the offline action queue changes (an action is
   * queued, synced, or the drain completes). Used to update the offline
   * status badge; the callback should re-check queue state itself (e.g. via
   * getQueuedActions) rather than receiving a count here, since multiple
   * queue mutations can coalesce before the UI re-renders.
   */
  onOfflineQueueChanged?: () => void;
  /**
   * P093 – Called when the server rejects the WS connection with a specific
   * reason (currently only "PASSWORD_REQUIRED" is acted on client-side; other
   * reasons are logged but otherwise behave as before P093 — the connection
   * just doesn't retry).
   */
  onAccessDenied?: (reason: string, roomId: string) => void;
}

export class CollaborationManager {
  wsClientId: string | null = null;
  currentRoomId = 'default';
  /** The room whose commits this client has received; null before the first. */
  private loadedRoomId: string | null = null;
  /** Identifies this client in REST requests until the server has assigned an id. */
  private readonly provisionalClientId = crypto.randomUUID();
  /** P091 – this client's own role in the current room; null until the welcome handshake completes. */
  myRole: string | null = null;

  private presenceClients: PresenceClient[] = [];
  private remoteCursors: Record<string, string> = {}; // clientId → element id
  private collabOpen = false;

  private readonly ws: WsClient;
  private readonly cb: CollabCallbacks;

  // ── P067: Auto-expire timers for remote object locks ─────────────────────
  private lockExpireTimers = new Map<string, ReturnType<typeof setTimeout>>();

  // ── P080: Presenter / follower state ─────────────────────────────────────
  private _isPresenting = false;
  private followingClientId: string | null = null;
  private viewSyncTimer: ReturnType<typeof setInterval> | null = null;
  /** clientId of the active presenter in this room (null = no active presenter) */
  private presenterClientId: string | null = null;

  // ─── P006: draw-delta state ───────────────────────────────────────────────
  /**
   * Snapshot of the last broadcast canvas state, keyed by object id.
   * Stores both the serialised string (for O(1) change detection) and the
   * parsed object (for property-level diff without re-parsing).
   */
  private lastBroadcastSnapshot: Record<string, { json: string; obj: Record<string, unknown> }> = {};
  private lastBroadcastBackground: unknown;
  /** Pending draw-delta flush timer. */
  private drawFlushTimer: ReturnType<typeof setTimeout> | null = null;

  // ─── P006: cursor throttle state ─────────────────────────────────────────
  private lastCursorSent = 0;

  constructor(ws: WsClient, callbacks: CollabCallbacks) {
    this.ws = ws;
    this.cb = callbacks;

    this.ws.onMessage = (data) => this.handleMessage(data);
    this.ws.onStatusChange = (status) => this.handleStatusChange(status);
    this.ws.onAccessDenied = (reason, roomId) => this.cb.onAccessDenied?.(reason, roomId);
  }

  // ─── REST event helper ────────────────────────────────────────────────────

  /**
   * Send a room event to the server via REST API.
   *
   * All client-initiated events (draw, commit, branch-update, cursor, profile,
   * object-lock/unlock, follow-*, view-sync) are now submitted as HTTP POST
   * requests.  The server validates, persists (where needed), and then
   * broadcasts a WebSocket message to all connected room members.
   *
   * P092 – `draw` and `commits` are additionally queued to IndexedDB and
   * retried on reconnect when offline (see offline/offlineDb.ts,
   * offlineSync.ts). Other event types (cursor, profile, locks, follow,
   * view-sync, branch) are inherently live/ephemeral or carry meaningfully
   * different offline semantics (e.g. replaying a stale cursor position or a
   * branch switch after reconnecting doesn't make sense the way replaying a
   * commit does) and are intentionally NOT queued — same as before P092,
   * errors there are logged and silently swallowed since transient REST
   * failures for those event types should not interrupt the UX.
   */
  private _postEvent(path: string, body: Record<string, unknown>): void {
    // Live events mean nothing before the welcome handshake. Commits, rollbacks and deletions must be saved in any
    // case: a host without WebSockets never welcomes anybody.
    const mustBeSaved = path === 'commits' || body.isRollback === true || body.isDeleted === true;
    if (!this.wsClientId && !mustBeSaved) return;
    const roomId = this.wsClientId ? this.currentRoomId : this.ws.room;
    const fullBody = { clientId: this.wsClientId ?? this.provisionalClientId, ...body };
    const queueable = OFFLINE_QUEUEABLE_PATHS.has(path as OfflineActionPath);

    if (queueable && !isOnline()) {
      void this._queueOfflineAction(roomId, path as OfflineActionPath, fullBody);
      return;
    }

    const url = `/api/rooms/${encodeURIComponent(roomId)}/${path}`;
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fullBody),
    }).then((res) => {
      if (mustBeSaved && !res.ok) {
        logger.warn(`[CollabManager] ${path} rejected (${res.status})`);
        const action = path === 'commits' ? 'commit' : body.isDeleted ? 'deletion' : 'rollback';
        showToast(`⚠ The ${action} could not be saved on the server`, true);
      }
      if (path === 'commits') void this.combineIfBehind(res);
    }, (err: unknown) => {
      logger.warn(`[CollabManager] REST event failed (${path}): ${String(err)}`);
      // P092 – navigator.onLine can false-negative (report online on a dead
      // connection); a request that fails anyway is queued as a fallback so
      // draw/commit data isn't silently dropped on a flaky connection.
      if (queueable) void this._queueOfflineAction(roomId, path as OfflineActionPath, fullBody);
    });
  }

  /** The answer to a commit says when somebody else has moved the branch on in the meantime. */
  private async combineIfBehind(res: Response): Promise<void> {
    if (res.status !== 201) return;
    const { sha, branchHead } = (await res.json()) as { sha: string; branchHead?: BranchHead };
    if (branchHead) this.cb.combineWithRoom?.(sha, branchHead, this.ws.isConnected());
  }

  /** P092 – persists a draw/commit action to the offline queue and updates the UI badge. */
  private async _queueOfflineAction(roomId: string, path: OfflineActionPath, body: Record<string, unknown>): Promise<void> {
    await enqueueAction({
      id: crypto.randomUUID(),
      roomId,
      path,
      body,
      ts: Date.now(),
    });
    this.cb.onOfflineQueueChanged?.();
  }

  /**
   * P092 – Replays the offline queue for the current room. Called once the server is known to be
   * reachable, which the browser's `online` event alone does not say.
   */
  async syncOfflineQueue(): Promise<void> {
    const result = await drainOfflineQueue(
      this.currentRoomId,
      () => this.cb.onOfflineQueueChanged?.(),
      async (url, init) => {
        const res = await fetch(url, init);
        if (String(url).endsWith('/commits')) void this.combineIfBehind(res);
        return res;
      },
    );
    if (result.synced > 0) {
      showToast(`✓ Synced ${result.synced} offline change${result.synced === 1 ? '' : 's'}`);
    }
    if (result.stoppedEarly) {
      logger.warn(`[CollabManager] Offline queue drain stopped early; ${result.remaining} action(s) still queued`);
    }
    this.cb.onOfflineQueueChanged?.();
  }

  /** Make a room the current one: in the URL, in the invite link and for the next visit. */
  private enterRoom(roomId: string): void {
    this.currentRoomId = roomId;

    // Reflect room id in the URL bar.  Only inject `?branch=` when the
    // incoming URL carries no branch param – preserving a deep-link
    // `?branch=feat` so that applyGitState() can still honour it.
    const url = new URL(window.location.href);
    url.searchParams.set('room', this.currentRoomId);
    if (!url.searchParams.get('branch')) {
      const gitState = this.cb.getGitState();
      const initBranch = gitState.detached ? undefined : gitState.HEAD;
      if (initBranch) url.searchParams.set('branch', initBranch);
    }
    window.history.replaceState({}, '', url.toString());

    // Build the invite link from the finalised URL so it includes the
    // correct room (and branch, if one was just set above).
    const link = this.roomInviteLink(this.currentRoomId);
    const myPeerEl = document.getElementById('myPeerId');
    if (myPeerEl) myPeerEl.textContent = link;

    // Notify the app layer so it can persist the last-visited room.
    this.cb.onRoomJoined?.(this.currentRoomId);
  }

  // ─── Message routing ──────────────────────────────────────────────────────

  private handleMessage(data: WsMessage): void {
    switch (data.type) {
      case 'welcome': {
        this.wsClientId = data.clientId as string;
        this.enterRoom((data.roomId as string) || this.currentRoomId);
        this.loadedRoomId = this.currentRoomId;
        if (typeof data.role === 'string') {
          this.myRole = data.role;
          this.cb.onRoleChanged?.(data.role);
        }

        const peerStatus = document.getElementById('peerStatus');
        if (peerStatus) {
          peerStatus.textContent = `✓ Connected to room '${this.currentRoomId}'`;
          peerStatus.className = 'peer-status ok';
        }

        // Announce profile via REST so the server can update WS client state.
        const gitStateForProfile = this.cb.getGitState();
        const profileBranch = gitStateForProfile.detached ? undefined : gitStateForProfile.HEAD;
        this.sendProfile(
          this.ws.name,
          this.ws.color,
          profileBranch,
          profileBranch ? gitStateForProfile.branches[profileBranch] : undefined,
        );
        // fullsync-request stays as WS (peer-to-peer canvas state sync)
        this.ws.send({ type: 'fullsync-request', senderId: this.wsClientId });

        // P092 – a live WS connection means we're genuinely back online;
        // replay anything queued while disconnected (including across a
        // reload, since the queue is IndexedDB-backed).
        void this.syncOfflineQueue();
        break;
      }

      case 'presence': {
        this.presenceClients = Array.isArray(data.clients)
          ? (data.clients as PresenceClient[])
          : [];
        this.updateCollabUI();
        // Remove stale remote cursors
        const ids = new Set(this.presenceClients.map((c) => c.clientId));
        for (const id of Object.keys(this.remoteCursors)) {
          if (!ids.has(id)) {
            document.getElementById(this.remoteCursors[id])?.remove();
            delete this.remoteCursors[id];
          }
        }
        break;
      }

      case 'user-left': {
        const leftId = data.clientId as string;
        if (this.remoteCursors[leftId]) {
          document.getElementById(this.remoteCursors[leftId])?.remove();
          delete this.remoteCursors[leftId];
        }
        // P067 – clear lock for the departed peer
        if (leftId) {
          clearTimeout(this.lockExpireTimers.get(leftId));
          this.lockExpireTimers.delete(leftId);
          this.cb.clearRemoteLock?.(leftId);
        }
        // P080 – if the presenter left, exit follow mode
        if (this.followingClientId === leftId) this.followingClientId = null;
        if (this.presenterClientId === leftId) this.presenterClientId = null;
        break;
      }

      case 'cursor': {
        this.updateRemoteCursor(data.senderId as string, {
          x: data.x as number,
          y: data.y as number,
          name: (data.senderName as string) || 'User',
          color: (data.senderColor as string) || '#7c6eff',
        });
        break;
      }

      case 'draw': {
        this.cb.loadCanvasData(data.canvas as string);
        this.cb.renderTimeline();
        break;
      }

      case 'draw-delta': {
        // Apply an incremental canvas delta from a peer (P006).
        this._applyDrawDelta(
          data.added as Record<string, unknown>[] | undefined,
          data.modified as Record<string, unknown>[] | undefined,
          data.removed as string[] | undefined,
        );
        break;
      }

      case 'commit': {
        // Polling also returns this client's own commits, and a reconnect repeats old ones.
        if ((data.sha as string) in this.cb.getGitState().commits) break;
        this.cb.receiveCommit(data.sha as string, data.commit, this.ws.isConnected());
        this.cb.renderTimeline();
        showToast('📥 Commit received: ' + (data.commit as { message: string })?.message);
        break;
      }

      // P053 – handle branch pointer updates (rollback/switch) from peers
      case 'branch-update': {
        if (data.isRollback && typeof data.branch === 'string' && typeof data.headSha === 'string') {
          this.cb.applyBranchUpdate(data.branch, data.headSha, this.ws.isConnected());
        }
        if (data.isDeleted && typeof data.branch === 'string') this.cb.applyBranchDeletion?.(data.branch);
        this.cb.renderTimeline();
        this.cb.updateUI();
        break;
      }

      case 'comments-changed':
        document.dispatchEvent(new CustomEvent(COMMENTS_CHANGED));
        break;

      case 'role-update': {
        // P091 – server pushed a new role for this connection (an owner
        // just changed it). Targeted to this connection specifically —
        // no userId check needed, unlike a room-wide broadcast.
        if (typeof data.role === 'string') {
          this.myRole = data.role;
          this.cb.onRoleChanged?.(data.role);
        }
        break;
      }

      case 'fullsync-request': {
        const gitState = this.cb.getGitState();
        this.ws.send({
          type: 'fullsync',
          targetId: data.senderId as string,
          commits: gitState.commits,
          branches: gitState.branches,
          HEAD: gitState.HEAD,
          detached: gitState.detached,
        });
        break;
      }

      case 'fullsync': {
        if (data.targetId && data.targetId !== this.wsClientId) break;
        this.cb.applyGitState({
          commits: (data.commits as Record<string, unknown>) || {},
          branches: (data.branches as Record<string, string>) || {},
          HEAD: data.HEAD as string,
          detached: (data.detached as string | null) ?? null,
        });
        this.loadedRoomId = this.ws.room;
        this.cb.onRoomLoaded?.(this.ws.room);
        // Reset delta snapshot so the next broadcast is a full draw.
        this.lastBroadcastSnapshot = {};
        this.cb.renderTimeline();
        this.cb.updateUI();
        break;
      }

      default:
        // P067 – object lock/unlock messages
        if (data.type === 'object-lock') {
          const senderId = data.senderId as string;
          if (senderId && senderId !== this.wsClientId) {
            const objectIds = (data.objectIds as string[]) ?? [];
            const color = (data.senderColor as string) || (data.color as string) || '#fbbf24';
            this.cb.applyRemoteLock?.(senderId, objectIds, color);
            clearTimeout(this.lockExpireTimers.get(senderId));
            const timer = setTimeout(() => {
              this.cb.clearRemoteLock?.(senderId);
              this.lockExpireTimers.delete(senderId);
            }, 5_000);
            this.lockExpireTimers.set(senderId, timer);
          }
          break;
        }
        if (data.type === 'object-unlock') {
          const senderId = data.senderId as string;
          if (senderId) {
            clearTimeout(this.lockExpireTimers.get(senderId));
            this.lockExpireTimers.delete(senderId);
            this.cb.clearRemoteLock?.(senderId);
          }
          break;
        }

        // P080 – presenter / follow mode messages
        if (data.type === 'follow-request') {
          const presenterName = (data.senderName as string) || 'A peer';
          const senderId = data.senderId as string;
          this.presenterClientId = senderId;
          // Auto-follow: immediately start following the presenter.
          // A future enhancement can show a dismiss button instead.
          this.followingClientId = senderId;
          this._postEvent('follow', { action: 'accept' });
          showToast(`${presenterName} is presenting — following their view`);
          break;
        }
        if (data.type === 'follow-stop') {
          if (this.followingClientId === data.senderId) {
            this.followingClientId = null;
            this.presenterClientId = null;
          }
          break;
        }
        if (data.type === 'view-sync') {
          if (this.followingClientId === data.senderId) {
            const vpt = data.vpt as [number, number, number, number, number, number];
            if (Array.isArray(vpt) && vpt.length === 6) {
              this.cb.applyViewport?.(vpt);
            }
          }
          break;
        }
        break;
    }
  }

  private handleStatusChange(status: import('../types').ConnectionStatus): void {
    const liveInd = document.getElementById('liveInd');
    if (liveInd) {
      liveInd.style.display = status === 'connected' ? 'block' : 'none';
    }

    if (status === 'offline' || status === 'connecting') {
      this.presenceClients = [];
      this.updateCollabUI();
      // P067 – clear all remote locks when disconnected
      for (const [id, timer] of this.lockExpireTimers) {
        clearTimeout(timer);
        this.cb.clearRemoteLock?.(id);
      }
      this.lockExpireTimers.clear();
      // P080 – stop presenting / following when disconnected
      this._stopPresenting();
      this.followingClientId = null;
      this.presenterClientId = null;
    }

    if (status === 'reconnecting' || status === 'offline') {
      this.startFallback();
    } else {
      this.ws.stopPolling();
    }
  }

  /** Without a connection, load the room and receive new commits via REST. */
  private startFallback(): void {
    const { room } = this.ws;
    if (this.currentRoomId !== room) this.enterRoom(room);
    this.ws.startPolling({
      isKnown: (sha) => sha in this.cb.getGitState().commits,
      isRollback: (branch, from, to) => {
        const { branches, commits } = this.cb.getGitState();
        return branches[branch] === from && buildsOn(from, to, commits as Record<string, Commit>);
      },
      loadRoom: this.loadedRoomId !== room,
      onDenied: (reason) => this.cb.onAccessDenied?.(reason, room),
    });
    void this.syncOfflineQueue();

    const peerStatus = document.getElementById('peerStatus');
    if (peerStatus) {
      peerStatus.textContent = this.ws.hasBeenConnected
        ? '🟡 Live connection lost. Commits are saved, live drawing is paused.'
        : '📡 Commits are saved and shared. Live drawing is not available here.';
      peerStatus.className = 'peer-status polling';
    }
  }

  // ─── Cursor rendering ─────────────────────────────────────────────────────

  private updateRemoteCursor(clientId: string, data: { x: number; y: number; name: string; color: string }): void {
    if (!clientId || clientId === this.wsClientId) return;
    const layer = document.getElementById('cursor-layer');
    if (!layer) return;

    let el = document.getElementById('rcursor-' + clientId);
    if (!el) {
      el = document.createElement('div');
      el.className = 'rcursor';
      el.id = 'rcursor-' + clientId;
      layer.appendChild(el);
      this.remoteCursors[clientId] = el.id;
    }
    el.replaceChildren();
    const tip = document.createElement('div');
    tip.className = 'rcursor-tip';
    tip.style.borderBottomColor = data.color;
    const nameEl = document.createElement('div');
    nameEl.className = 'rcursor-name';
    nameEl.style.background = data.color;
    nameEl.textContent = data.name;
    el.appendChild(tip);
    el.appendChild(nameEl);
    el.style.left = data.x + 'px';
    el.style.top = data.y + 'px';
  }

  // ─── Broadcast helpers (P006) ─────────────────────────────────────────────

  /**
   * Schedule a draw-delta broadcast.  Calls are coalesced: at most one flush
   * fires every DRAW_THROTTLE_MS milliseconds.  Pass `immediate = true` on
   * mouse-up / end-of-stroke to send the final state right away.
   */
  broadcastDraw(immediate = false): void {
    if (!this.ws.isConnected()) return;

    if (immediate) {
      if (this.drawFlushTimer !== null) {
        clearTimeout(this.drawFlushTimer);
        this.drawFlushTimer = null;
      }
      this._flushDrawDelta();
      return;
    }

    if (this.drawFlushTimer === null) {
      this.drawFlushTimer = setTimeout(() => {
        this.drawFlushTimer = null;
        this._flushDrawDelta();
      }, DRAW_THROTTLE_MS);
    }
  }

  /** Compute and transmit a draw-delta (or full `draw` if snapshot is empty). */
  private _flushDrawDelta(): void {
    if (!this.ws.isConnected()) return;

    const canvasJson = this.cb.getCanvasData();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(canvasJson) as Record<string, unknown>;
    } catch {
      logger.warn('[CollabManager] Failed to parse canvas JSON for delta');
      return;
    }
    const objects = (parsed.objects as Record<string, unknown>[] | undefined) ?? [];

    // Build current snapshot: id → { json, obj } in a single pass.
    const currentSnapshot: Record<string, { json: string; obj: Record<string, unknown> }> = {};
    for (const obj of objects) {
      const id = obj._id as string | undefined;
      if (id) currentSnapshot[id] = { json: JSON.stringify(obj), obj };
    }

    const prev = this.lastBroadcastSnapshot;
    const backgroundChanged = parsed.background !== this.lastBroadcastBackground;
    this.lastBroadcastBackground = parsed.background;

    // A delta needs a prior snapshot and carries objects only, neither their order nor the background.
    const needsFullDraw =
      backgroundChanged || layerOrderChanged(Object.keys(prev), Object.keys(currentSnapshot));
    if (needsFullDraw || (Object.keys(prev).length === 0 && objects.length > 0)) {
      this._postEvent('draw', { type: 'draw', canvas: canvasJson });
      this.lastBroadcastSnapshot = currentSnapshot;
      return;
    }
    const added: Record<string, unknown>[] = [];
    // `modified` carries only the _id plus changed properties (minimal patch).
    const modified: Record<string, unknown>[] = [];
    const removed: string[] = [];

    for (const [id, { json, obj: currObj }] of Object.entries(currentSnapshot)) {
      if (!prev[id]) {
        // New object — send full JSON so the peer can add it.
        added.push(currObj);
      } else if (prev[id].json !== json) {
        // Changed object — diff properties against the stored parsed copy
        // (no re-parsing needed).
        const prevObj = prev[id].obj;
        const patch: Record<string, unknown> = { _id: id };
        for (const [k, v] of Object.entries(currObj)) {
          if (k === '_id') continue;
          const pv = prevObj[k];
          // Fast path: primitive equality; slow path: deep equality.
          if (pv !== v && (typeof v !== 'object' || typeof pv !== 'object' || !deepEqual(pv, v))) {
            patch[k] = v;
          }
        }
        if (Object.keys(patch).length > 1) modified.push(patch);
      }
    }
    for (const id of Object.keys(prev)) {
      if (!currentSnapshot[id]) removed.push(id);
    }

    if (added.length === 0 && modified.length === 0 && removed.length === 0) return;

    this._postEvent('draw', { type: 'draw-delta', added, modified, removed });
    this.lastBroadcastSnapshot = currentSnapshot;
  }

  /** Apply an incoming draw-delta from a peer by patching the current canvas. */
  private _applyDrawDelta(
    added: Record<string, unknown>[] = [],
    modified: Record<string, unknown>[] = [],
    removed: string[] = [],
  ): void {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(this.cb.getCanvasData()) as Record<string, unknown>;
    } catch {
      logger.warn('[CollabManager] Failed to parse canvas JSON for delta apply');
      return;
    }

    const objects = (parsed.objects as Record<string, unknown>[] | undefined) ?? [];
    const objMap: Record<string, Record<string, unknown>> = {};
    for (const obj of objects) {
      const id = obj._id as string | undefined;
      if (id) objMap[id] = obj;
    }

    for (const obj of added) {
      const id = obj._id as string | undefined;
      if (id) objMap[id] = obj;
    }
    for (const obj of modified) {
      const id = obj._id as string | undefined;
      // A patch for an object that never arrived is no object, and one of those keeps the whole drawing from loading.
      if (id && objMap[id]) objMap[id] = { ...objMap[id], ...obj };
    }
    for (const id of removed) {
      delete objMap[id];
    }

    parsed.objects = Object.values(objMap);
    this.cb.loadCanvasData(JSON.stringify(parsed));

    // Reset snapshot so the next local broadcast is a full `draw` rather than
    // diffing against a now-stale pre-peer-update baseline.
    this.lastBroadcastSnapshot = {};
  }

  /**
   * Throttled cursor broadcast: at most one message every CURSOR_THROTTLE_MS.
   */
  broadcastCursor(e: { e: MouseEvent }): void {
    if (!this.ws.isConnected()) return;
    const now = Date.now();
    if (now - this.lastCursorSent < CURSOR_THROTTLE_MS) return;
    this.lastCursorSent = now;

    const rect = document.getElementById('canvas-wrap')?.getBoundingClientRect();
    if (!rect) return;
    this._postEvent('cursor', {
      type: 'cursor',
      x: e.e.clientX - rect.left,
      y: e.e.clientY - rect.top,
      senderName: this.ws.name,
      senderColor: this.ws.color,
    });
    // P080 – any canvas interaction while following exits follow mode
    if (this.followingClientId) this.exitFollowMode();
  }

  // P067 – broadcast that the local user selected objects (object-lock)
  broadcastLock(objectIds: string[]): void {
    if (!this.ws.isConnected() || objectIds.length === 0) return;
    this._postEvent('object-lock', { type: 'object-lock', objectIds, senderColor: this.ws.color });
  }

  // P067 – broadcast that the local user deselected objects (object-unlock)
  broadcastUnlock(): void {
    if (!this.ws.isConnected()) return;
    this._postEvent('object-unlock', { type: 'object-unlock' });
  }

  // ─── Coordinator-facing REST event methods ────────────────────────────────

  /**
   * Submit a new commit to the server via REST API.
   * The server persists the commit to the database and broadcasts it to peers.
   */
  sendCommit(sha: string, commit: unknown): void {
    this._postEvent('commits', {
      type: 'commit',
      sha,
      commit,
      senderName: this.ws.name,
      senderColor: this.ws.color,
    });
  }

  /**
   * Notify the server of a branch checkout or rollback via REST API.
   * The server updates in-memory presence state and broadcasts to peers.
   */
  sendBranchUpdate(branch: string | null, headSha: string, options?: { isRollback?: boolean; isDeleted?: boolean; detached?: boolean }): void {
    this._postEvent('branch', {
      type: 'branch-update',
      branch,
      headSha,
      isRollback: options?.isRollback ?? false,
      isDeleted: options?.isDeleted ?? false,
      detached: options?.detached ?? false,
      senderName: this.ws.name,
      senderColor: this.ws.color,
    });
  }

  /**
   * Update this client's display profile (name, colour, branch) via REST API.
   */
  sendProfile(name: string, color: string, branch?: string, headSha?: string | null): void {
    this._postEvent('profile', {
      type: 'profile',
      name,
      color,
      ...(branch !== undefined ? { branch } : {}),
      ...(headSha !== undefined ? { headSha: headSha ?? undefined } : {}),
    });
  }

  // ─── Presence UI ──────────────────────────────────────────────────────────

  updateCollabUI(): void {
    const others = this.presenceClients.filter((c) => c.clientId !== this.wsClientId);

    const list = document.getElementById('connectedList');
    if (list) {
      list.replaceChildren();
      for (const c of others) {
        const peer = document.createElement('div');
        peer.className = 'connected-peer';

        // Colour dot
        const dot = document.createElement('div');
        dot.style.cssText = `width:6px;height:6px;background:${c.color || 'var(--a3)'};border-radius:50%;flex-shrink:0`;
        peer.appendChild(dot);

        // Name + branch column
        const info = document.createElement('div');
        info.style.cssText = 'display:flex;flex-direction:column;overflow:hidden';

        const nameEl = document.createElement('span');
        nameEl.style.cssText = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:0.8rem';
        nameEl.textContent = (c.name || 'User').slice(0, 20);
        info.appendChild(nameEl);

        // P079 – branch label
        if (c.branch) {
          const branchEl = document.createElement('span');
          branchEl.style.cssText = 'font-size:0.65rem;color:var(--a1,#7c6eff);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:0.8';
          branchEl.textContent = '\u23b7 ' + c.branch.slice(0, 24);
          info.appendChild(branchEl);
        }

        peer.appendChild(info);
        list.appendChild(peer);
      }
    }

    const row = document.getElementById('avatarRow');
    if (row) {
      row.replaceChildren();
      for (const c of others.slice(0, 4)) {
        const av = document.createElement('div');
        av.className = 'av';
        av.setAttribute('role', 'listitem');
        av.setAttribute('aria-label', c.name || 'User');
        av.style.background = c.color || '#7c6eff';
        av.textContent = (c.name || 'U').slice(0, 1).toUpperCase();
        row.appendChild(av);
      }
    }
  }

  // P079 – Presence accessors used by BranchCoordinator
  getPresenceClients(): PresenceClient[] {
    return [...this.presenceClients];
  }

  getMyClientId(): string {
    return this.wsClientId ?? '';
  }

  // ─── Room management ──────────────────────────────────────────────────────

  roomInviteLink(roomId: string): string {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    return url.toString();
  }

  sanitizeRoomId(value: string): string {
    const cleaned = (value || 'default').trim().slice(0, 40).replace(/[^a-zA-Z0-9_-]/g, '-');
    return cleaned || 'default';
  }

  /**
   * Extract the room ID from the `?room=` URL parameter.
   *
   * @param fallback – Used when the URL carries no `room` param (e.g. the
   *   last-visited room restored from localStorage, or a freshly-generated
   *   UUID for first-time visitors).  Falls back to `'default'` when the
   *   fallback is also empty.
   */
  getRoomFromUrl(fallback = 'default'): string {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('room') || '').trim();
    return this.sanitizeRoomId(raw || fallback || 'default');
  }

  /** Extract the branch name from the `?branch=` URL parameter, or return an empty string. */
  getBranchFromUrl(): string {
    const params = new URLSearchParams(window.location.search);
    return (params.get('branch') || '').trim();
  }

  copyPeerId(): void {
    const link = this.roomInviteLink(this.currentRoomId || 'default');
    void navigator.clipboard.writeText(link).then(() => showToast('✓ Invite link copied'));
  }

  toggleCollabPanel(): void {
    this.collabOpen = !this.collabOpen;
    document.getElementById('collab-panel')?.classList.toggle('open', this.collabOpen);
  }

  // ── P080: Presenter mode ──────────────────────────────────────────────────

  get isPresenting(): boolean { return this._isPresenting; }

  /** Broadcast a follow-request to all room peers and start sending view-sync at 8 Hz. */
  startPresenting(): void {
    if (this._isPresenting) return;
    this._isPresenting = true;
    this._postEvent('follow', {
      action: 'request',
      senderName: this.ws.name,
      senderColor: this.ws.color,
    });
    // Update the "Present" button visual
    document.getElementById('presentBtn')?.classList.add('presenting');
    // Broadcast viewport at 8 Hz while presenting
    this.viewSyncTimer = setInterval(() => {
      const vpt = this.cb.getViewport?.();
      if (vpt) {
        const gitState = this.cb.getGitState();
        this._postEvent('view-sync', {
          type: 'view-sync',
          vpt,
          branch: gitState.detached ? undefined : gitState.HEAD,
          headSha: gitState.detached !== null
            ? gitState.detached
            : (gitState.branches[gitState.HEAD] ?? null),
        });
      }
    }, 125); // 1000ms / 8 = 125ms
  }

  /** Stop presenting and notify all followers. */
  private _stopPresenting(): void {
    if (!this._isPresenting) return;
    this._isPresenting = false;
    if (this.viewSyncTimer !== null) {
      clearInterval(this.viewSyncTimer);
      this.viewSyncTimer = null;
    }
    document.getElementById('presentBtn')?.classList.remove('presenting');
  }

  stopPresenting(): void {
    this._stopPresenting();
    this._postEvent('follow', { action: 'stop', senderName: this.ws.name, senderColor: this.ws.color });
  }

  /** Toggle presenter mode from the UI button. */
  togglePresenting(): void {
    if (this._isPresenting) {
      this.stopPresenting();
    } else {
      this.startPresenting();
    }
  }

  /** Exit follow mode (triggered by local interaction while following). */
  exitFollowMode(): void {
    if (!this.followingClientId) return;
    this.followingClientId = null;
    this.presenterClientId = null;
    showToast('Exited follow mode');
  }

  connectToPeerUI(myName: string, myColor: string): void {
    const input = document.getElementById('remotePeerInput') as HTMLInputElement | null;
    const requestedRoom = this.sanitizeRoomId(
      (input?.value ?? '').trim() || this.currentRoomId || 'default',
    );
    if (input) input.value = requestedRoom;

    if (this.ws.isConnected() && requestedRoom === this.currentRoomId) {
      showToast('Already connected to this room');
      return;
    }

    const peerStatus = document.getElementById('peerStatus');
    if (peerStatus) {
      peerStatus.textContent = 'Connecting…';
      peerStatus.className = 'peer-status';
    }

    this.ws.connect(requestedRoom, myName, myColor);
  }

  closeExternalCursors(): void {
    for (const id of Object.keys(this.remoteCursors)) {
      document.getElementById(this.remoteCursors[id])?.remove();
    }
    this.remoteCursors = {};
  }

  // P020: Release all resources held by this manager.
  destroy(): void {
    // Cancel any pending draw-delta flush timer.
    if (this.drawFlushTimer !== null) {
      clearTimeout(this.drawFlushTimer);
      this.drawFlushTimer = null;
    }
    // Cancel all per-peer lock-expire timers so they don't fire
    // after the manager has been destroyed.
    for (const timer of this.lockExpireTimers.values()) {
      clearTimeout(timer);
    }
    this.lockExpireTimers.clear();
    // P080 – stop presenter mode (clears view-sync interval and UI state).
    this._stopPresenting();
    this.followingClientId = null;
    this.presenterClientId = null;
    // Remove all remote cursor DOM elements.
    for (const elId of Object.values(this.remoteCursors)) {
      document.getElementById(elId)?.remove();
    }
    this.remoteCursors = {};
    this.lastBroadcastSnapshot = {};
  }
}

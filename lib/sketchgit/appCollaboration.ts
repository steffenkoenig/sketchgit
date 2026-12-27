import { ACCESS_DENIED, ROOM_JOINED } from './accessEvents';
import { CollaborationManager } from './realtime/collaborationManager';
import { WsClient } from './realtime/wsClient';
import { GitModel } from './git/gitModel';
import { combineWithRoom, dropReplacedBeginning, moveBranch, receiveCommit, showNewerVersion } from './git/incomingCommit';
import { COMMENTS_CHANGED } from './comments';
import { showToast } from './ui/toast';
import { CanvasEngine } from './canvas/canvasEngine';
import { TimelineCoordinator } from './coordinators/timelineCoordinator';
import type { DraftCoordinator } from './coordinators/draftCoordinator';
import { savePreferences, setBranchInUrl } from './userPreferences';
import { getQueuedActions } from './offline/offlineDb';
import { removeRoomDrafts } from './offline/drafts';
import { forgetRoom } from './localData';
import { isOnline, onNetworkStatusChange } from './offline/networkStatus';

/**
 * P092 – Updates the offline-mode status badge based on current network
 * status and the offline queue depth for `roomId`. Mirrors the
 * `readOnlyBadge` pattern below: a single persistent DOM node, created
 * lazily and removed when there's nothing to show. `role="status"` +
 * `aria-live="polite"` so screen readers announce transitions without
 * relying on the badge's color alone (P092's accessibility requirement).
 */
async function updateOfflineBadge(roomId: string): Promise<void> {
  const online = isOnline();
  const queued = online ? (await getQueuedActions(roomId)).length : 0;
  let badge = document.getElementById('offlineBadge');

  const show = !online || queued > 0;
  if (!show) {
    badge?.remove();
    return;
  }

  if (!badge) {
    badge = document.createElement('div');
    badge.id = 'offlineBadge';
    badge.setAttribute('role', 'status');
    badge.setAttribute('aria-live', 'polite');
    document.body.appendChild(badge);
  }

  if (!online) {
    badge.textContent = 'Offline — changes are saved locally and will sync when you reconnect';
    badge.className = 'offline-badge offline';
  } else {
    badge.textContent = `Syncing ${queued} offline change${queued === 1 ? '' : 's'}…`;
    badge.className = 'offline-badge syncing';
  }
}

const CONFLICT_MESSAGE =
  '⚠ Somebody saved changes that conflict with yours. When you commit, your version gets its own branch.';

function applyGitStateToModels(
  state: { commits: Record<string, unknown>; branches: Record<string, string>; HEAD: string; detached: string | null },
  git: GitModel,
  collab: CollaborationManager,
  startupPrefs: { lastBranchName?: string } | null,
  getCanvas: () => CanvasEngine,
  ws: WsClient
) {
  const shaOnScreen = git.detached ?? git.branches[git.HEAD];
  const versionOnScreen = git.commits[shaOnScreen]?.canvas;
  Object.assign(git.commits, state.commits);
  // A branch the room does not have although it has its commit was deleted while this client was away.
  for (const [name, sha] of Object.entries(git.branches)) {
    if (!(name in state.branches) && sha in state.commits) delete git.branches[name];
  }
  Object.assign(git.branches, state.branches);
  if (state.HEAD) git.HEAD = state.HEAD;
  git.detached = state.detached ?? null;
  dropReplacedBeginning(git, shaOnScreen);

  const preferredBranch = collab.getBranchFromUrl() || (startupPrefs?.lastBranchName ?? '');
  const isOtherBranch =
    preferredBranch !== '' && state.branches[preferredBranch] !== undefined && preferredBranch !== git.HEAD;
  if (isOtherBranch) git.checkout(preferredBranch);

  // Keep what the user drew while the room was loading or the connection was down. Where both changed
  // the same thing, the room wins.
  const commit = git.commits[git.detached ?? git.branches[isOtherBranch ? preferredBranch : git.HEAD]];
  const canvas = getCanvas();
  const hadUnsavedChanges = canvas.isDirty;
  if (commit) {
    const isKept = showNewerVersion(canvas, versionOnScreen, commit.canvas);
    if (!isKept) canvas.loadCanvasData(commit.canvas);
    if (!isKept || !hadUnsavedChanges) canvas.clearDirty();
  }

  if (isOtherBranch) {
    setBranchInUrl(preferredBranch);
    collab.sendProfile(ws.name, ws.color, preferredBranch, git.branches[preferredBranch] ?? null);
  }
}

export function setupCollaborationManager(
  ws: WsClient,
  git: GitModel,
  startupPrefs: { lastBranchName?: string } | null,
  getCanvas: () => CanvasEngine,
  getTl: () => TimelineCoordinator,
  getDrafts: () => DraftCoordinator
): CollaborationManager {
  let collab: CollaborationManager;

  collab = new CollaborationManager(ws, {
    getCanvasData: () => getCanvas().getCanvasData(),
    // Live drawing of others: from now on an older draft must not replace what is on screen.
    loadCanvasData: (data) => { getDrafts().noteRemoteDrawing(); getCanvas().loadCanvasData(data); },
    renderTimeline: () => getTl().refresh(),
    updateUI: () => getTl().updateUI(),
    getGitState: () => ({
      commits: git.commits as Record<string, unknown>,
      branches: git.branches,
      HEAD: git.HEAD,
      detached: git.detached,
    }),
    applyGitState: (state) => applyGitStateToModels(state, git, collab, startupPrefs, getCanvas, ws),
    receiveCommit: (sha, commit, isLive) => {
      if (!receiveCommit(git, getCanvas(), sha, commit, isLive)) {
        showToast(CONFLICT_MESSAGE, true);
      }
    },
    applyBranchUpdate: (branch, headSha, isLive) => {
      if (!moveBranch(git, getCanvas(), branch, headSha, isLive)) showToast(CONFLICT_MESSAGE, true);
    },
    // Whoever has the branch open keeps it; their next commit brings it back for everybody.
    applyBranchDeletion: (branch) => { git.deleteBranch(branch); },
    combineWithRoom: (sha, head, isLive) => {
      const { sha: next, ownBranch } = combineWithRoom(git, getCanvas(), sha, head, isLive);
      getTl().refresh();
      getTl().updateUI();
      if (next === null) return;
      collab.sendCommit(next, git.commits[next]);
      if (ownBranch === undefined) {
        showToast('✓ Combined with changes somebody else made at the same time');
        return;
      }
      setBranchInUrl(git.HEAD);
      savePreferences({ lastBranchName: git.HEAD });
      showToast(`⚠ Somebody changed the same thing. Your version is on the branch '${ownBranch}'.`, true);
    },
    applyRemoteLock: (clientId, objectIds, color) => getCanvas().applyRemoteLock(clientId, objectIds, color),
    clearRemoteLock: (clientId) => getCanvas().clearRemoteLock(clientId),
    applyViewport: (vpt) => getCanvas().applyViewport(vpt),
    getViewport: () => getCanvas().getViewport(),
    onRoomJoined: (roomId) => {
      savePreferences({ lastRoomId: roomId });
      void getDrafts().roomOpened(roomId);
      document.dispatchEvent(new CustomEvent(COMMENTS_CHANGED));
      document.dispatchEvent(new CustomEvent(ROOM_JOINED));
    },
    onRoomLoaded: (roomId) => void getDrafts().roomLoaded(roomId),
    // P091 – VIEWER role gets a visibly read-only canvas: drawing tools are
    // dimmed and unclickable, and a persistent badge explains why. This is
    // a UX affordance only — the actual enforcement is server-side (P034
    // WS/REST checks); a VIEWER whose client somehow bypassed this couldn't
    // draw anyway, their attempt would just be silently rejected.
    onRoleChanged: (role) => {
      document.body.classList.toggle('role-viewer', role === 'VIEWER');
      let badge = document.getElementById('readOnlyBadge');
      if (role === 'VIEWER') {
        if (!badge) {
          badge = document.createElement('div');
          badge.id = 'readOnlyBadge';
          badge.setAttribute('role', 'status');
          badge.textContent = 'Read-only — you have viewer access to this room';
          document.body.appendChild(badge);
        }
      } else {
        badge?.remove();
      }
    },
    // P092 – re-check offline queue depth whenever it changes (action
    // queued, synced, or drain completes).
    onOfflineQueueChanged: () => void updateOfflineBadge(collab.currentRoomId),
    // P093 – surface a password prompt when the room requires one. For a
    // private room the page says that it is private and what to do.
    onAccessDenied: (reason, roomId) => {
      // Without a session (PRIVATE_ROOM) the person can sign in again; their draft waits for that.
      if (reason === 'NOT_A_MEMBER') void removeRoomDrafts(roomId);
      if (reason === 'ROOM_DELETED') {
        // Writing stops first, so that nothing is stored again after it has been removed.
        getDrafts().forget(roomId);
        void forgetRoom(roomId);
      }
      if (reason !== 'PASSWORD_REQUIRED') {
        document.dispatchEvent(new CustomEvent(ACCESS_DENIED, { detail: { reason } }));
        return;
      }
      document.dispatchEvent(
        new CustomEvent('sketchgit:roomPasswordRequired', { detail: { roomId } }),
      );
    },
  });

  // P092 – also react to raw browser online/offline transitions so the
  // badge appears the instant connectivity drops, even before the user has
  // made an edit that would otherwise trigger onOfflineQueueChanged.
  onNetworkStatusChange(() => {
    void updateOfflineBadge(collab.currentRoomId);
    // With a live connection the welcome message does this.
    if (isOnline() && ws.isPolling()) void collab.syncOfflineQueue();
  });

  return collab;
}

// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WsProfileSchema } from '../../api/wsSchemas';
import { showToast } from '../ui/toast';
import { CollaborationManager, CollabCallbacks } from './collaborationManager';
import type { WsClient } from './wsClient';
import type { WsMessage, ConnectionStatus } from '../types';
import { getQueuedActions, clearAllActions } from '../offline/offlineDb';

// ─── Mock fetch (REST events now go via HTTP, not WS) ────────────────────────

const mockFetch = vi.fn().mockResolvedValue({ ok: true });
vi.stubGlobal('fetch', mockFetch);

// ─── Mock WsClient ────────────────────────────────────────────────────────────

function makeMockWs() {
  const ws = {
    name: 'TestUser',
    color: '#7c6eff',
    onMessage: null as ((data: WsMessage) => void) | null,
    onStatusChange: null as ((status: ConnectionStatus) => void) | null,
    onClientId: null as ((id: string) => void) | null,
    onAccessDenied: null as ((reason: string, roomId: string) => void) | null,
    send: vi.fn(),
    sendBatched: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    isConnected: vi.fn().mockReturnValue(true),
    startPolling: vi.fn(),
    stopPolling: vi.fn(),
    isPolling: vi.fn().mockReturnValue(false),
    room: 'room-1',
    hasBeenConnected: false,
  };
  return ws;
}

type MockWs = ReturnType<typeof makeMockWs>;

vi.mock('../ui/toast', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../ui/toast')>();
  return { ...mod, showToast: vi.fn(mod.showToast) };
});

// ─── Mock Callbacks ───────────────────────────────────────────────────────────

function makeCallbacks(canvasJson = '{"version":"5","objects":[]}') {
  return {
    getCanvasData: vi.fn().mockReturnValue(canvasJson),
    loadCanvasData: vi.fn(),
    renderTimeline: vi.fn(),
    updateUI: vi.fn(),
    getGitState: vi.fn().mockReturnValue({
      commits: { sha1: { sha: 'sha1', message: 'init' } },
      branches: { main: 'sha1' },
      HEAD: 'main',
      detached: null,
    }),
    applyGitState: vi.fn(),
    receiveCommit: vi.fn(),
    applyBranchUpdate: vi.fn(),
    applyBranchDeletion: vi.fn(),
  } satisfies CollabCallbacks;
}

// ─── DOM setup helper ─────────────────────────────────────────────────────────

function setupDom() {
  document.body.innerHTML = `
    <div id="myPeerId"></div>
    <div id="peerStatus"></div>
    <div id="liveInd"></div>
    <div id="connectedList"></div>
    <div id="avatarRow"></div>
    <div id="cursor-layer"></div>
    <div id="canvas-wrap" style="left:0;top:0;width:800px;height:600px"></div>
    <input id="remotePeerInput" value="" />
    <div id="collab-panel"></div>
    <div id="toast"></div>
  `;
}

// ─── Shorthand: send a message through the manager ───────────────────────────

function send(ws: MockWs, msg: WsMessage) {
  ws.onMessage!(msg);
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('CollaborationManager – construction', () => {
  it('registers onMessage and onStatusChange on the WsClient', () => {
    setupDom();
    const ws = makeMockWs();
    new CollaborationManager(ws as unknown as WsClient, makeCallbacks());
    expect(ws.onMessage).toBeTypeOf('function');
    expect(ws.onStatusChange).toBeTypeOf('function');
  });

  it('P093: registers onAccessDenied on the WsClient and relays it to the callback', () => {
    setupDom();
    const ws = makeMockWs();
    const cb = makeCallbacks();
    const onAccessDenied = vi.fn();
    new CollaborationManager(ws as unknown as WsClient, { ...cb, onAccessDenied });
    expect(ws.onAccessDenied).toBeTypeOf('function');

    ws.onAccessDenied?.('PASSWORD_REQUIRED', 'room-1');
    expect(onAccessDenied).toHaveBeenCalledWith('PASSWORD_REQUIRED', 'room-1');
  });
});

describe('CollaborationManager – message handling', () => {
  let ws: MockWs;
  let cb: ReturnType<typeof makeCallbacks>;
  let collab: CollaborationManager;

  beforeEach(() => {
    setupDom();
    ws = makeMockWs();
    cb = makeCallbacks();
    collab = new CollaborationManager(ws as unknown as WsClient, cb);
  });

  // ── welcome ─────────────────────────────────────────────────────────────

  it('welcome: stores clientId and roomId', () => {
    send(ws, { type: 'welcome', clientId: 'c1', roomId: 'room-abc' });
    expect(collab.wsClientId).toBe('c1');
    expect(collab.currentRoomId).toBe('room-abc');
  });

  it('welcome: updates #myPeerId with invite link', () => {
    send(ws, { type: 'welcome', clientId: 'c1', roomId: 'room-xyz' });
    expect(document.getElementById('myPeerId')!.textContent).toContain('room-xyz');
  });

  it('welcome: sends profile via REST and fullsync-request via WS', () => {
    mockFetch.mockClear();
    send(ws, { type: 'welcome', clientId: 'c1', roomId: 'r1' });
    // fullsync-request stays on WS
    const types = ws.send.mock.calls.map((c: unknown[]) => (c[0] as WsMessage).type);
    expect(types).toContain('fullsync-request');
    // profile is now submitted via REST
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/profile'),
      expect.objectContaining({ method: 'POST' }),
    );
    const [, request] = mockFetch.mock.calls.find(([url]) => String(url).endsWith('/profile'))!;
    const body: unknown = JSON.parse((request as { body: string }).body);
    expect(WsProfileSchema.safeParse(body).error).toBeUndefined();
  });

  it('welcome: keeps currentRoomId when roomId is absent from message', () => {
    collab.currentRoomId = 'my-room';
    send(ws, { type: 'welcome', clientId: 'c2' } as WsMessage);
    expect(collab.currentRoomId).toBe('my-room');
  });

  // ── presence ────────────────────────────────────────────────────────────

  it('presence: populates connectedList with other peers', () => {
    collab.wsClientId = 'me';
    send(ws, {
      type: 'presence',
      clients: [
        { clientId: 'me', name: 'Me', color: '#ff0' },
        { clientId: 'peer1', name: 'Alice', color: '#f00' },
      ],
    } as WsMessage);
    expect(document.getElementById('connectedList')!.children).toHaveLength(1);
  });

  it('presence: removes stale remote cursors for disconnected clients', () => {
    collab.wsClientId = 'me';
    // First add a stale cursor manually
    const layer = document.getElementById('cursor-layer')!;
    const el = document.createElement('div');
    el.id = 'rcursor-stale';
    layer.appendChild(el);
    (collab as unknown as { remoteCursors: Record<string, string> }).remoteCursors['stale'] = 'rcursor-stale';

    send(ws, {
      type: 'presence',
      clients: [{ clientId: 'me', name: 'Me', color: '#ff0' }],
    } as WsMessage);
    expect(document.getElementById('rcursor-stale')).toBeNull();
  });

  // ── user-left ───────────────────────────────────────────────────────────

  it('user-left: removes cursor element for that client', () => {
    const layer = document.getElementById('cursor-layer')!;
    const el = document.createElement('div');
    el.id = 'rcursor-abc';
    layer.appendChild(el);
    (collab as unknown as { remoteCursors: Record<string, string> }).remoteCursors['abc'] = 'rcursor-abc';

    send(ws, { type: 'user-left', clientId: 'abc' } as WsMessage);
    expect(document.getElementById('rcursor-abc')).toBeNull();
  });

  // ── cursor ──────────────────────────────────────────────────────────────

  it('cursor: creates a remote cursor element', () => {
    collab.wsClientId = 'me';
    send(ws, {
      type: 'cursor',
      senderId: 'peer1',
      senderName: 'Bob',
      senderColor: '#0f0',
      x: 50,
      y: 100,
    } as WsMessage);
    const el = document.getElementById('rcursor-peer1');
    expect(el).not.toBeNull();
  });

  it('cursor: ignores own cursor (senderId === wsClientId)', () => {
    collab.wsClientId = 'me';
    send(ws, {
      type: 'cursor',
      senderId: 'me',
      senderName: 'Me',
      senderColor: '#0f0',
      x: 10,
      y: 20,
    } as WsMessage);
    expect(document.getElementById('rcursor-me')).toBeNull();
  });

  // ── draw ─────────────────────────────────────────────────────────────────

  it('draw: calls loadCanvasData and renderTimeline', () => {
    const data = '{"version":"5","objects":[]}';
    send(ws, { type: 'draw', canvas: data } as WsMessage);
    expect(cb.loadCanvasData).toHaveBeenCalledWith(data);
    expect(cb.renderTimeline).toHaveBeenCalled();
  });

  // ── draw-delta ───────────────────────────────────────────────────────────

  it('draw-delta: merges added objects into canvas', () => {
    const newObj = { _id: 'obj1', type: 'rect', left: 10, top: 20 };
    send(ws, { type: 'draw-delta', added: [newObj], modified: [], removed: [] } as WsMessage);
    expect(cb.loadCanvasData).toHaveBeenCalled();
    const loaded = JSON.parse((cb.loadCanvasData as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    const ids = (loaded.objects as { _id: string }[]).map((o) => o._id);
    expect(ids).toContain('obj1');
  });

  it('draw-delta: removes deleted objects from canvas', () => {
    const canvas = JSON.stringify({ version: '5', objects: [{ _id: 'obj1', type: 'rect' }] });
    cb.getCanvasData.mockReturnValue(canvas);
    send(ws, { type: 'draw-delta', added: [], modified: [], removed: ['obj1'] } as WsMessage);
    const loaded = JSON.parse((cb.loadCanvasData as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    const ids = (loaded.objects as { _id: string }[]).map((o) => o._id);
    expect(ids).not.toContain('obj1');
  });

  it('draw-delta: ignores a patch for an object that never arrived', () => {
    cb.getCanvasData.mockReturnValue(JSON.stringify({ version: '5', objects: [{ _id: 'obj1', type: 'rect' }] }));
    send(ws, { type: 'draw-delta', added: [], modified: [{ _id: 'lost', left: 5 }], removed: [] } as WsMessage);
    const loaded = JSON.parse((cb.loadCanvasData as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    expect(loaded.objects).toEqual([{ _id: 'obj1', type: 'rect' }]);
  });

  it('draw-delta: merges property patches into existing objects', () => {
    const canvas = JSON.stringify({
      version: '5',
      objects: [{ _id: 'obj1', type: 'rect', fill: 'red' }],
    });
    cb.getCanvasData.mockReturnValue(canvas);
    send(ws, {
      type: 'draw-delta',
      added: [],
      modified: [{ _id: 'obj1', fill: 'blue' }],
      removed: [],
    } as WsMessage);
    const loaded = JSON.parse((cb.loadCanvasData as ReturnType<typeof vi.fn>).mock.calls[0][0]);
    const obj = (loaded.objects as { _id: string; fill: string }[]).find((o) => o._id === 'obj1');
    expect(obj?.fill).toBe('blue');
  });

  // ── commit ───────────────────────────────────────────────────────────────

  it('commit: calls receiveCommit and renderTimeline', () => {
    const commitData = { sha: 'abc123', message: 'test commit' };
    send(ws, { type: 'commit', sha: 'abc123', commit: commitData } as WsMessage);
    expect(cb.receiveCommit).toHaveBeenCalledWith('abc123', commitData, true);
    expect(cb.renderTimeline).toHaveBeenCalled();
  });

  it('commit: ignores one the client already has', () => {
    send(ws, { type: 'commit', sha: 'sha1', commit: { message: 'init' } } as WsMessage);
    expect(cb.receiveCommit).not.toHaveBeenCalled();
  });

  // P053 – branch-update
  it('branch-update (isRollback=true): calls applyBranchUpdate + renderTimeline + updateUI', () => {
    send(ws, { type: 'branch-update', branch: 'main', headSha: 'sha_old', isRollback: true } as WsMessage);
    expect(cb.applyBranchUpdate).toHaveBeenCalledWith('main', 'sha_old', true);
    expect(cb.renderTimeline).toHaveBeenCalled();
    expect(cb.updateUI).toHaveBeenCalled();
  });

  it('branch-update (isRollback=false): does NOT call applyBranchUpdate but still refreshes UI', () => {
    send(ws, { type: 'branch-update', branch: 'feature', headSha: 'sha1', isRollback: false } as WsMessage);
    expect(cb.applyBranchUpdate).not.toHaveBeenCalled();
    expect(cb.renderTimeline).toHaveBeenCalled();
    expect(cb.updateUI).toHaveBeenCalled();
  });

  it('branch-update (isDeleted=true): calls applyBranchDeletion and refreshes', () => {
    send(ws, { type: 'branch-update', branch: 'feature', headSha: 'sha1', isDeleted: true } as WsMessage);
    expect(cb.applyBranchDeletion).toHaveBeenCalledWith('feature');
    expect(cb.applyBranchUpdate).not.toHaveBeenCalled();
    expect(cb.renderTimeline).toHaveBeenCalled();
  });

  // ── fullsync-request ─────────────────────────────────────────────────────

  it('fullsync-request: sends back the current git state', () => {
    collab.wsClientId = 'me';
    send(ws, { type: 'fullsync-request', senderId: 'peer1' } as WsMessage);
    const sent = ws.send.mock.calls.find(
      (c: unknown[]) => (c[0] as WsMessage).type === 'fullsync',
    );
    expect(sent).toBeDefined();
    expect((sent![0] as WsMessage & { targetId: string }).targetId).toBe('peer1');
  });

  // ── fullsync ─────────────────────────────────────────────────────────────

  it('fullsync: applies git state when targetId matches our clientId', () => {
    collab.wsClientId = 'me';
    const state = { commits: {}, branches: { main: 'sha1' }, HEAD: 'main', detached: null };
    send(ws, { type: 'fullsync', targetId: 'me', ...state } as WsMessage);
    expect(cb.applyGitState).toHaveBeenCalledWith(state);
    expect(cb.renderTimeline).toHaveBeenCalled();
    expect(cb.updateUI).toHaveBeenCalled();
  });

  it('fullsync: ignores messages intended for another client', () => {
    collab.wsClientId = 'me';
    const state = { commits: {}, branches: {}, HEAD: 'main', detached: null };
    send(ws, { type: 'fullsync', targetId: 'someone-else', ...state } as WsMessage);
    expect(cb.applyGitState).not.toHaveBeenCalled();
  });

  it('fullsync: applies when targetId is undefined (broadcast)', () => {
    collab.wsClientId = 'me';
    const state = { commits: {}, branches: {}, HEAD: 'main', detached: null };
    send(ws, { type: 'fullsync', ...state } as WsMessage);
    expect(cb.applyGitState).toHaveBeenCalled();
  });
});

describe('CollaborationManager – status changes', () => {
  let ws: MockWs;
  let collab: CollaborationManager;

  beforeEach(() => {
    setupDom();
    ws = makeMockWs();
    collab = new CollaborationManager(ws as unknown as WsClient, makeCallbacks());
  });

  it('shows liveInd when status is "connected"', () => {
    ws.onStatusChange!('connected');
    expect(document.getElementById('liveInd')!.style.display).toBe('block');
  });

  it('hides liveInd when status is "offline"', () => {
    ws.onStatusChange!('offline');
    expect(document.getElementById('liveInd')!.style.display).toBe('none');
  });

  it('clears presence list when status becomes "offline"', () => {
    // Populate presenceClients via a 'presence' message first
    collab.wsClientId = 'me';
    send(ws, {
      type: 'presence',
      clients: [{ clientId: 'peer1', name: 'Bob', color: '#f00' }],
    } as WsMessage);
    // Now go offline
    ws.onStatusChange!('offline');
    expect(document.getElementById('connectedList')!.children).toHaveLength(0);
  });
});

describe('CollaborationManager – without a live connection', () => {
  let ws: MockWs;
  let cb: ReturnType<typeof makeCallbacks>;
  let collab: CollaborationManager;
  const onRoomJoined = vi.fn();
  const onAccessDenied = vi.fn();
  const COMMIT = { branch: 'main', message: 'first', canvas: '{"objects":[]}', parent: 'sha1' };

  beforeEach(() => {
    mockFetch.mockClear();
    vi.mocked(showToast).mockClear();
    onRoomJoined.mockClear();
    window.history.replaceState({}, '', '/');
    setupDom();
    ws = makeMockWs();
    ws.isConnected.mockReturnValue(false);
    cb = makeCallbacks();
    collab = new CollaborationManager(ws as unknown as WsClient, { ...cb, onRoomJoined, onAccessDenied });
  });

  it('loads the room via REST after the first failed attempt', () => {
    ws.onStatusChange!('reconnecting');
    expect(ws.startPolling).toHaveBeenCalledWith(expect.objectContaining({ loadRoom: true }));
    const { isKnown } = ws.startPolling.mock.calls[0][0];
    expect([isKnown('sha1'), isKnown('sha2')]).toEqual([true, false]);
  });

  it('puts the room in the URL and the invite link and remembers it', () => {
    ws.onStatusChange!('reconnecting');
    expect(new URL(window.location.href).searchParams.get('room')).toBe('room-1');
    expect(document.getElementById('myPeerId')!.textContent).toContain('room=room-1');
    expect(onRoomJoined).toHaveBeenCalledWith('room-1');
  });

  it('only asks for new commits after a connection was lost', () => {
    send(ws, { type: 'welcome', clientId: 'me', roomId: 'room-1' } as WsMessage);
    ws.onStatusChange!('reconnecting');
    expect(ws.startPolling).toHaveBeenCalledWith(expect.objectContaining({ loadRoom: false }));
  });

  it('stops polling once connected', () => {
    ws.onStatusChange!('connected');
    expect(ws.stopPolling).toHaveBeenCalled();
  });

  it('asks for the password when the room needs one', () => {
    ws.onStatusChange!('reconnecting');
    ws.startPolling.mock.calls[0][0].onDenied('PASSWORD_REQUIRED');
    expect(onAccessDenied).toHaveBeenCalledWith('PASSWORD_REQUIRED', 'room-1');
  });

  it('saves a commit although the server never welcomed the client', () => {
    collab.sendCommit('sha2', COMMIT as never);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/rooms/room-1/commits');
    expect(JSON.parse(init.body as string)).toMatchObject({ clientId: expect.stringMatching(/.+/), sha: 'sha2' });
  });

  it('saves a rollback, but no other branch event', () => {
    collab.sendBranchUpdate('main', 'sha1', { isRollback: false });
    expect(mockFetch).not.toHaveBeenCalled();
    collab.sendBranchUpdate('main', 'sha1', { isRollback: true });
    expect(mockFetch.mock.calls[0][0]).toBe('/api/rooms/room-1/branch');
  });

  it('lets the app combine both versions when somebody else was faster', async () => {
    const combineWithRoom = vi.fn();
    collab = new CollaborationManager(ws as unknown as WsClient, { ...cb, combineWithRoom });
    const branchHead = { sha: 'theirs', branch: 'main', message: 'x', canvas: '{}' };
    mockFetch.mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ sha: 'sha2', branchHead }) });
    collab.sendCommit('sha2', COMMIT as never);
    await vi.waitFor(() => expect(combineWithRoom).toHaveBeenCalledWith('sha2', branchHead, false));
  });

  it('takes only a branch the client did not move itself back to an earlier commit', () => {
    cb.getGitState.mockReturnValue({
      commits: { sha1: { parents: [] }, sha2: { parents: ['sha1'] } }, branches: { main: 'sha2' }, HEAD: 'main', detached: null,
    });
    ws.onStatusChange!('reconnecting');
    const { isRollback } = ws.startPolling.mock.calls[0][0];
    expect([isRollback('main', 'sha2', 'sha1'), isRollback('main', 'sha1', 'sha2'), isRollback('main', 'sha3', 'sha1')])
      .toEqual([true, false, false]);
  });

  it('says so when the server refuses a commit', async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 500 });
    collab.sendCommit('sha2', COMMIT as never);
    await vi.waitFor(() => expect(showToast).toHaveBeenCalledWith(expect.stringContaining('could not be saved'), true));
  });
});

describe('CollaborationManager – broadcastDraw', () => {
  let ws: MockWs;
  let cb: ReturnType<typeof makeCallbacks>;
  let collab: CollaborationManager;

  beforeEach(() => {
    vi.useFakeTimers();
    mockFetch.mockClear();
    setupDom();
    ws = makeMockWs();
    cb = makeCallbacks();
    collab = new CollaborationManager(ws as unknown as WsClient, cb);
    // Simulate welcome handshake so _postEvent is not blocked.
    (collab as unknown as { wsClientId: string }).wsClientId = 'test-client';
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('immediate=true: sends draw message via REST right away', () => {
    const canvas = JSON.stringify({ version: '5', objects: [{ _id: 'a', type: 'rect' }] });
    cb.getCanvasData.mockReturnValue(canvas);
    collab.broadcastDraw(true);
    // First broadcast with no snapshot → sends full 'draw' via REST
    const drawCalls = mockFetch.mock.calls.filter(
      (c: unknown[]) => (c[0] as string).includes('/draw'),
    );
    expect(drawCalls.length).toBeGreaterThan(0);
    const body = JSON.parse((drawCalls[0][1] as RequestInit).body as string) as Record<string, unknown>;
    expect(body.type).toBe('draw');
  });

  it('immediate=false: coalesces multiple calls into one flush', () => {
    const canvas = JSON.stringify({ version: '5', objects: [{ _id: 'a', type: 'rect' }] });
    cb.getCanvasData.mockReturnValue(canvas);
    collab.broadcastDraw(false);
    collab.broadcastDraw(false);
    collab.broadcastDraw(false);
    vi.runOnlyPendingTimers();
    // Only one REST call should have happened
    const drawCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/draw'));
    expect(drawCalls).toHaveLength(1);
  });

  it('does nothing when socket is not connected', () => {
    ws.isConnected.mockReturnValue(false);
    collab.broadcastDraw(true);
    // No REST call for draw
    const drawCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/draw'));
    expect(drawCalls).toHaveLength(0);
  });

  it('does nothing before the welcome message assigns a clientId', () => {
    // Reset clientId to simulate pre-welcome state
    (collab as unknown as { wsClientId: null }).wsClientId = null;
    const canvas = JSON.stringify({ version: '5', objects: [{ _id: 'a', type: 'rect' }] });
    cb.getCanvasData.mockReturnValue(canvas);
    collab.broadcastDraw(true);
    const drawCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/draw'));
    expect(drawCalls).toHaveLength(0);
  });

  it('sends draw-delta after second broadcast (snapshot already set)', () => {
    const canvas = JSON.stringify({ version: '5', objects: [{ _id: 'a', type: 'rect', fill: 'red' }] });
    cb.getCanvasData.mockReturnValue(canvas);
    collab.broadcastDraw(true); // sets the snapshot
    mockFetch.mockClear();

    // Change the canvas
    const canvas2 = JSON.stringify({ version: '5', objects: [{ _id: 'a', type: 'rect', fill: 'blue' }] });
    cb.getCanvasData.mockReturnValue(canvas2);
    collab.broadcastDraw(true); // should send draw-delta via REST
    const drawCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/draw'));
    expect(drawCalls.length).toBeGreaterThan(0);
    const body = JSON.parse((drawCalls[0][1] as RequestInit).body as string) as Record<string, unknown>;
    expect(body.type).toBe('draw-delta');
  });

  it.each([
    ['the background changes', { objects: ['a', 'b'], background: '#ffffff' }],
    ['the layers change', { objects: ['b', 'a'], background: '#0a0a0f' }],
  ])('sends the whole drawing when %s, because a delta cannot carry it', (_name, after) => {
    const drawing = ({ objects, background }: { objects: string[]; background: string }) =>
      JSON.stringify({ version: '5', objects: objects.map((id) => ({ _id: id, type: 'rect' })), background });
    cb.getCanvasData.mockReturnValue(drawing({ objects: ['a', 'b'], background: '#0a0a0f' }));
    collab.broadcastDraw(true);
    mockFetch.mockClear();

    cb.getCanvasData.mockReturnValue(drawing(after));
    collab.broadcastDraw(true);
    const [, init] = mockFetch.mock.calls.find((c: unknown[]) => (c[0] as string).includes('/draw')) as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ type: 'draw', canvas: drawing(after) });
  });

  it('does not send draw-delta when canvas is unchanged', () => {
    const canvas = JSON.stringify({ version: '5', objects: [{ _id: 'a', type: 'rect', fill: 'red' }] });
    cb.getCanvasData.mockReturnValue(canvas);
    collab.broadcastDraw(true); // sets snapshot
    mockFetch.mockClear();
    collab.broadcastDraw(true); // no changes
    const drawCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/draw'));
    expect(drawCalls).toHaveLength(0);
  });
});

describe('CollaborationManager – P092 offline queueing', () => {
  let ws: MockWs;
  let cb: ReturnType<typeof makeCallbacks>;
  let collab: CollaborationManager;
  let onLineSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    await clearAllActions();
    mockFetch.mockClear();
    mockFetch.mockResolvedValue({ ok: true });
    setupDom();
    ws = makeMockWs();
    cb = makeCallbacks();
    collab = new CollaborationManager(ws as unknown as WsClient, cb);
    collab.wsClientId = 'test-client';
    onLineSpy = vi.spyOn(navigator, 'onLine', 'get');
  });

  afterEach(() => {
    onLineSpy.mockRestore();
  });

  it('queues a draw broadcast to IndexedDB instead of fetching when offline', async () => {
    onLineSpy.mockReturnValue(false);
    const canvas = JSON.stringify({ version: '5', objects: [{ _id: 'a', type: 'rect' }] });
    cb.getCanvasData.mockReturnValue(canvas);
    collab.broadcastDraw(true);
    // Let the fire-and-forget enqueue microtask settle.
    // Wait for the fire-and-forget enqueue to land — fake-indexeddb's async
    // simulation spans multiple task-queue turns, so poll rather than
    // assume a single setTimeout(0) tick is enough.
    await vi.waitFor(async () => {
      expect(await getQueuedActions('default')).not.toHaveLength(0);
    });

    const drawCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/draw'));
    expect(drawCalls).toHaveLength(0);
    const queued = await getQueuedActions('default');
    expect(queued).toHaveLength(1);
    expect(queued[0].path).toBe('draw');
  });

  it('queues a commit to IndexedDB instead of fetching when offline', async () => {
    onLineSpy.mockReturnValue(false);
    collab.sendCommit('sha1', { sha: 'sha1', message: 'test' });
    // Wait for the fire-and-forget enqueue to land — fake-indexeddb's async
    // simulation spans multiple task-queue turns, so poll rather than
    // assume a single setTimeout(0) tick is enough.
    await vi.waitFor(async () => {
      expect(await getQueuedActions('default')).not.toHaveLength(0);
    });

    const commitCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/commits'));
    expect(commitCalls).toHaveLength(0);
    const queued = await getQueuedActions('default');
    expect(queued).toHaveLength(1);
    expect(queued[0].path).toBe('commits');
    expect((queued[0].body as { sha: string }).sha).toBe('sha1');
  });

  it('does NOT queue non-draw/commit events (e.g. cursor) when offline — those stay fire-and-forget', async () => {
    onLineSpy.mockReturnValue(false);
    collab.broadcastCursor({ e: { clientX: 10, clientY: 20 } as MouseEvent });
    // Nothing should ever be enqueued here, so there's no queue-state to
    // poll for — just give any (erroneous) fire-and-forget enqueue a moment
    // to have landed before asserting it didn't.
    await new Promise((r) => setTimeout(r, 20));
    const queued = await getQueuedActions('default');
    expect(queued).toHaveLength(0);
  });

  it('queues as a fallback when online but the fetch itself fails (network flake)', async () => {
    onLineSpy.mockReturnValue(true);
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const canvas = JSON.stringify({ version: '5', objects: [{ _id: 'a', type: 'rect' }] });
    cb.getCanvasData.mockReturnValue(canvas);
    collab.broadcastDraw(true);
    // Wait for the fire-and-forget enqueue to land — fake-indexeddb's async
    // simulation spans multiple task-queue turns, so poll rather than
    // assume a single setTimeout(0) tick is enough.
    await vi.waitFor(async () => {
      expect(await getQueuedActions('default')).not.toHaveLength(0);
    });

    const queued = await getQueuedActions('default');
    expect(queued).toHaveLength(1);
  });

  it('calls onOfflineQueueChanged when an action is queued', async () => {
    onLineSpy.mockReturnValue(false);
    const onOfflineQueueChanged = vi.fn();
    const cbWithOffline = { ...cb, onOfflineQueueChanged };
    const collab2 = new CollaborationManager(ws as unknown as WsClient, cbWithOffline);
    collab2.wsClientId = 'test-client';
    collab2.sendCommit('sha1', { sha: 'sha1' });
    // Wait for the enqueue to actually land (fake-indexeddb's IDB simulation
    // spans multiple task-queue turns) rather than a fixed setTimeout, which
    // raced the callback in CI-speed runs.
    await vi.waitFor(async () => {
      expect(await getQueuedActions('default')).toHaveLength(1);
    });
    expect(onOfflineQueueChanged).toHaveBeenCalled();
  });

  it('drains the offline queue and replays it once a welcome message confirms reconnection', async () => {
    onLineSpy.mockReturnValue(false);
    collab.sendCommit('sha1', { sha: 'sha1', message: 'offline commit' });
    // Wait for the fire-and-forget enqueue to land — fake-indexeddb's async
    // simulation spans multiple task-queue turns, so poll rather than
    // assume a single setTimeout(0) tick is enough.
    await vi.waitFor(async () => {
      expect(await getQueuedActions('default')).not.toHaveLength(0);
    });
    expect(await getQueuedActions('default')).toHaveLength(1);

    onLineSpy.mockReturnValue(true);
    mockFetch.mockClear();
    mockFetch.mockResolvedValue({ ok: true });
    send(ws, { type: 'welcome', clientId: 'test-client', roomId: 'default' });
    // Wait for the drain (triggered by the welcome message) to empty the
    // queue, rather than assuming a fixed delay is enough.
    await vi.waitFor(async () => {
      expect(await getQueuedActions('default')).toHaveLength(0);
    });

    const commitCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/commits'));
    expect(commitCalls.length).toBeGreaterThan(0);
    expect(await getQueuedActions('default')).toHaveLength(0);
  });
});

describe('CollaborationManager – broadcastCursor', () => {
  let ws: MockWs;
  let collab: CollaborationManager;

  beforeEach(() => {
    setupDom();
    mockFetch.mockClear();
    ws = makeMockWs();
    collab = new CollaborationManager(ws as unknown as WsClient, makeCallbacks());
    // Simulate welcome handshake so _postEvent is not blocked.
    (collab as unknown as { wsClientId: string }).wsClientId = 'test-client';
  });

  it('sends cursor message via REST when connected and throttle window has passed', () => {
    const wrap = document.getElementById('canvas-wrap')!;
    vi.spyOn(wrap, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0,
      toJSON: () => ({}),
    });
    (collab as unknown as { lastCursorSent: number }).lastCursorSent = 0;
    collab.broadcastCursor({ e: { clientX: 100, clientY: 200 } as MouseEvent });
    // cursor is now submitted via REST
    const cursorCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/cursor'));
    expect(cursorCalls.length).toBeGreaterThan(0);
    const body = JSON.parse((cursorCalls[0][1] as RequestInit).body as string) as Record<string, unknown>;
    expect(body.type).toBe('cursor');
  });

  it('drops cursor events within the throttle window', () => {
    const wrap = document.getElementById('canvas-wrap')!;
    vi.spyOn(wrap, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0,
      toJSON: () => ({}),
    });
    (collab as unknown as { lastCursorSent: number }).lastCursorSent = Date.now(); // just sent
    collab.broadcastCursor({ e: { clientX: 100, clientY: 200 } as MouseEvent });
    const cursorCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/cursor'));
    expect(cursorCalls).toHaveLength(0);
  });

  it('does nothing when socket is not connected', () => {
    ws.isConnected.mockReturnValue(false);
    collab.broadcastCursor({ e: { clientX: 10, clientY: 20 } as MouseEvent });
    const cursorCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/cursor'));
    expect(cursorCalls).toHaveLength(0);
  });
});

describe('CollaborationManager – room utilities', () => {
  let ws: MockWs;
  let collab: CollaborationManager;

  beforeEach(() => {
    setupDom();
    ws = makeMockWs();
    collab = new CollaborationManager(ws as unknown as WsClient, makeCallbacks());
  });

  it('roomInviteLink includes the room id as a query parameter', () => {
    const link = collab.roomInviteLink('my-room');
    expect(link).toContain('room=my-room');
  });

  it('sanitizeRoomId strips disallowed characters', () => {
    expect(collab.sanitizeRoomId('hello world!')).toBe('hello-world-');
  });

  it('sanitizeRoomId falls back to "default" for empty input', () => {
    expect(collab.sanitizeRoomId('')).toBe('default');
  });

  it('getRoomFromUrl reads the room query param', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('http://localhost/?room=test-room'),
      writable: true,
    });
    expect(collab.getRoomFromUrl()).toBe('test-room');
  });

  it('toggleCollabPanel opens and closes the panel', () => {
    const panel = document.getElementById('collab-panel')!;
    collab.toggleCollabPanel();
    expect(panel.classList.contains('open')).toBe(true);
    collab.toggleCollabPanel();
    expect(panel.classList.contains('open')).toBe(false);
  });

  it('connectToPeerUI shows toast when already on the same room', () => {
    collab.currentRoomId = 'my-room';
    (document.getElementById('remotePeerInput') as HTMLInputElement).value = 'my-room';
    collab.connectToPeerUI('Alice', '#ff0');
    // isConnected = true, requestedRoom = 'my-room' = currentRoomId → toast
    expect(document.getElementById('toast')!.classList.contains('show')).toBe(true);
  });

  it('connectToPeerUI calls ws.connect for a new room', () => {
    collab.currentRoomId = 'old-room';
    (document.getElementById('remotePeerInput') as HTMLInputElement).value = 'new-room';
    collab.connectToPeerUI('Alice', '#ff0');
    expect(ws.connect).toHaveBeenCalledWith('new-room', 'Alice', '#ff0');
  });

  it('closeExternalCursors removes all remote cursor elements', () => {
    const layer = document.getElementById('cursor-layer')!;
    const el = document.createElement('div');
    el.id = 'rcursor-p1';
    layer.appendChild(el);
    (collab as unknown as { remoteCursors: Record<string, string> }).remoteCursors['p1'] = 'rcursor-p1';

    collab.closeExternalCursors();
    expect(document.getElementById('rcursor-p1')).toBeNull();
  });
});

describe('CollaborationManager – destroy', () => {
  it('cancels pending draw flush timer and removes cursor elements', () => {
    vi.useFakeTimers();
    mockFetch.mockClear();
    setupDom();
    const ws = makeMockWs();
    const cb = makeCallbacks();
    cb.getCanvasData.mockReturnValue(
      JSON.stringify({ version: '5', objects: [{ _id: 'a', type: 'rect' }] }),
    );
    const collab = new CollaborationManager(ws as unknown as WsClient, cb);
    // Simulate post-welcome state so _postEvent would fire if timer ran
    (collab as unknown as { wsClientId: string }).wsClientId = 'test-client';

    // Schedule a pending draw flush
    collab.broadcastDraw(false);

    // Add a remote cursor element
    const layer = document.getElementById('cursor-layer')!;
    const el = document.createElement('div');
    el.id = 'rcursor-p1';
    layer.appendChild(el);
    (collab as unknown as { remoteCursors: Record<string, string> }).remoteCursors['p1'] = 'rcursor-p1';

    collab.destroy();

    // Timer should be cancelled (no REST call should be made)
    vi.runAllTimers();
    const drawCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/draw'));
    expect(drawCalls).toHaveLength(0);

    // Cursor element should be removed
    expect(document.getElementById('rcursor-p1')).toBeNull();

    vi.useRealTimers();
  });

  it('cancels lock-expire timers and presenter interval', () => {
    vi.useFakeTimers();
    setupDom();
    const ws = makeMockWs();
    const cb = makeCallbacks();
    const collab = new CollaborationManager(ws as unknown as WsClient, cb);

    // Add a lock expire timer
    const lockSpy = vi.fn();
    const timerId = setTimeout(lockSpy, 5000);
    (collab as any).lockExpireTimers.set('p1', timerId);

    // Start presenter mode
    collab.startPresenting();
    expect(collab.isPresenting).toBe(true);

    collab.destroy();

    expect(collab.isPresenting).toBe(false);
    expect((collab as any).lockExpireTimers.size).toBe(0);

    vi.runAllTimers();
    expect(lockSpy).not.toHaveBeenCalled();
    expect(ws.sendBatched).not.toHaveBeenCalled();

    vi.useRealTimers();
  });
});

describe('P067 CollaborationManager – object-lock relay', () => {
  let collab: CollaborationManager;
  let ws: ReturnType<typeof makeMockWs>;

  let cb: CollabCallbacks & { applyRemoteLock: any; clearRemoteLock: any };

  beforeEach(() => {
    setupDom();
    ws = makeMockWs();
    cb = {
      ...makeCallbacks(),
      applyRemoteLock: vi.fn(),
      clearRemoteLock: vi.fn(),
    };
    collab = new CollaborationManager(ws as unknown as WsClient, cb);
    (ws as unknown as { onMessage: (m: WsMessage) => void }).onMessage = () => {};
  });

  it('calls applyRemoteLock when an object-lock message arrives', () => {
    vi.useFakeTimers();
    (collab as unknown as { handleMessage: (m: WsMessage) => void }).handleMessage({
      type: 'object-lock',
      senderId: 'peer1',
      senderColor: '#ff0',
      objectIds: ['obj-a', 'obj-b'],
    } as WsMessage);
    expect(cb.applyRemoteLock).toHaveBeenCalledWith('peer1', ['obj-a', 'obj-b'], '#ff0');
    vi.useRealTimers();
  });

  it('auto-expires lock after 5 seconds', () => {
    vi.useFakeTimers();
    (collab as unknown as { handleMessage: (m: WsMessage) => void }).handleMessage({
      type: 'object-lock',
      senderId: 'peer1',
      senderColor: '#ff0',
      objectIds: ['obj-a'],
    } as WsMessage);
    vi.advanceTimersByTime(5_001);
    expect(cb.clearRemoteLock).toHaveBeenCalledWith('peer1');
    vi.useRealTimers();
  });

  it('calls clearRemoteLock when an object-unlock message arrives', () => {
    (collab as unknown as { handleMessage: (m: WsMessage) => void }).handleMessage({
      type: 'object-unlock',
      senderId: 'peer1',
    } as WsMessage);
    expect(cb.clearRemoteLock).toHaveBeenCalledWith('peer1');
  });

  it('clears lock when user-left is received for the locking peer', () => {
    vi.useFakeTimers();
    (collab as unknown as { handleMessage: (m: WsMessage) => void }).handleMessage({
      type: 'object-lock',
      senderId: 'peer1',
      senderColor: '#ff0',
      objectIds: ['obj-a'],
    } as WsMessage);
    (collab as unknown as { handleMessage: (m: WsMessage) => void }).handleMessage({
      type: 'user-left',
      clientId: 'peer1',
    } as WsMessage);
    expect(cb.clearRemoteLock).toHaveBeenCalledWith('peer1');
    vi.useRealTimers();
  });
});

describe('P079 CollaborationManager – updateCollabUI with branch label', () => {
  it('shows branch label when peer has branch set', () => {
    setupDom();
    const ws = makeMockWs();
    const collab = new CollaborationManager(ws as unknown as WsClient, makeCallbacks());
    (collab as unknown as { wsClientId: string }).wsClientId = 'me';
    (collab as unknown as { presenceClients: import('../types').PresenceClient[] }).presenceClients = [
      { clientId: 'peer1', name: 'Alice', color: '#ff0', branch: 'feature/x' },
    ];
    collab.updateCollabUI();
    const list = document.getElementById('connectedList')!;
    expect(list.innerHTML).toContain('feature/x');
  });

  it('shows no branch label when peer branch is absent', () => {
    setupDom();
    const ws = makeMockWs();
    const collab = new CollaborationManager(ws as unknown as WsClient, makeCallbacks());
    (collab as unknown as { wsClientId: string }).wsClientId = 'me';
    (collab as unknown as { presenceClients: import('../types').PresenceClient[] }).presenceClients = [
      { clientId: 'peer1', name: 'Bob', color: '#f00' },
    ];
    collab.updateCollabUI();
    const list = document.getElementById('connectedList')!;
    expect(list.innerHTML).not.toContain('⎇');
  });

  it('getPresenceClients returns a copy of presenceClients', () => {
    setupDom();
    const ws = makeMockWs();
    const collab = new CollaborationManager(ws as unknown as WsClient, makeCallbacks());
    const peers = [{ clientId: 'p1', name: 'X', color: '#f' }];
    (collab as unknown as { presenceClients: import('../types').PresenceClient[] }).presenceClients = peers;
    const result = collab.getPresenceClients();
    expect(result).toEqual(peers);
    expect(result).not.toBe(peers); // should be a copy
  });
});

describe('P080 CollaborationManager – presenter mode', () => {
  it('startPresenting sends follow-request via REST and starts view-sync timer', () => {
    vi.useFakeTimers();
    mockFetch.mockClear();
    setupDom();
    const ws = makeMockWs();
    const collab = new CollaborationManager(ws as unknown as WsClient, makeCallbacks());
    (collab as unknown as { wsClientId: string }).wsClientId = 'me';
    collab.startPresenting();
    // follow-request now submitted via REST
    const followCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/follow'));
    expect(followCalls.length).toBeGreaterThan(0);
    const body = JSON.parse((followCalls[0][1] as RequestInit).body as string) as Record<string, unknown>;
    expect(body.action).toBe('request');
    expect(collab.isPresenting).toBe(true);
    collab.stopPresenting();
    vi.useRealTimers();
  });

  it('stopPresenting sends follow-stop via REST and clears timer', () => {
    vi.useFakeTimers();
    mockFetch.mockClear();
    setupDom();
    const ws = makeMockWs();
    const collab = new CollaborationManager(ws as unknown as WsClient, makeCallbacks());
    (collab as unknown as { wsClientId: string }).wsClientId = 'me';
    collab.startPresenting();
    mockFetch.mockClear();
    collab.stopPresenting();
    // follow-stop now submitted via REST
    const followCalls = mockFetch.mock.calls.filter((c: unknown[]) => (c[0] as string).includes('/follow'));
    expect(followCalls.length).toBeGreaterThan(0);
    const body = JSON.parse((followCalls[0][1] as RequestInit).body as string) as Record<string, unknown>;
    expect(body.action).toBe('stop');
    expect(collab.isPresenting).toBe(false);
    vi.useRealTimers();
  });
});

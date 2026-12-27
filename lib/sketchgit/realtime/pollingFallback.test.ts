// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PollingFallback, POLL_INTERVAL_MS } from './pollingFallback';
import { WsMessage } from '../types';

// ── Logger mock ───────────────────────────────────────────────────────────────
vi.mock('../logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeCommitItem(sha: string, branch = 'main') {
  return {
    sha,
    parent: null,
    parents: [],
    branch,
    message: `commit ${sha}`,
    ts: 1000,
    canvas: '{"objects":[]}',
    isMerge: false,
  };
}

function answer(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

/** A server that knows these commits. The list without drawings leaves the drawing out, as the real one does. */
function serve(commits: ReturnType<typeof makeCommitItem>[], state: object = {}) {
  vi.mocked(fetch).mockImplementation(async (url) =>
    answer(String(url).includes('canvas=true') ? { commits, ...state } : { commits: commits.map(({ sha }) => ({ sha })), ...state }),
  );
}

const urls = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url));

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('PollingFallback', () => {
  let received: WsMessage[];
  let known: Set<string>;
  let fallback: PollingFallback;
  const onDenied = vi.fn();
  const isRollback = vi.fn((_branch: string, from: string, to: string) => from === 'sha2' && to === 'sha1');

  const start = (loadRoom = false) =>
    fallback.start({ isKnown: (sha) => known.has(sha), isRollback, loadRoom, onDenied });
  const settle = () => vi.advanceTimersByTimeAsync(0);
  const nextPoll = () => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn());
    onDenied.mockClear();
    received = [];
    known = new Set();
    fallback = new PollingFallback('room 1', (msg) => {
      received.push(msg);
      if (msg.type === 'commit') known.add(msg.sha as string);
    });
    serve([]);
  });

  afterEach(() => {
    fallback.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is active between start() and stop()', () => {
    expect(fallback.isActive()).toBe(false);
    start();
    expect(fallback.isActive()).toBe(true);
    fallback.stop();
    expect(fallback.isActive()).toBe(false);
  });

  it('dispatches only commits the client does not have', async () => {
    known.add('sha1');
    serve([makeCommitItem('sha1'), makeCommitItem('sha2')]);
    start();
    await settle();
    expect(received.map((msg) => msg.sha)).toEqual(['sha2']);
  });

  it('dispatches a commit once', async () => {
    serve([makeCommitItem('sha1')]);
    start();
    await settle();
    await nextPoll();
    expect(received).toHaveLength(1);
  });

  it('does not download the drawings when there is nothing new', async () => {
    known.add('sha1');
    serve([makeCommitItem('sha1')]);
    start();
    await settle();
    await nextPoll();
    expect(urls()).toEqual(Array(2).fill('/api/rooms/room%201/commits?take=50'));
  });

  it('loads the whole room first when asked to', async () => {
    serve([makeCommitItem('sha1')], { branches: { main: 'sha1' }, HEAD: 'main', detached: null });
    start(true);
    await settle();
    expect(received).toEqual([{
      type: 'fullsync', commits: { sha1: makeCommitItem('sha1') }, branches: { main: 'sha1' }, HEAD: 'main', detached: null,
    }]);
  });

  it('reports a branch that was rolled back, once', async () => {
    const commits = [makeCommitItem('sha1'), makeCommitItem('sha2')];
    known = new Set(['sha1', 'sha2']);
    serve(commits, { branches: { main: 'sha2', idea: 'sha1' } });
    start();
    await settle();
    serve(commits, { branches: { main: 'sha1', idea: 'sha1' } });
    await nextPoll();
    await nextPoll();
    expect(received).toEqual([{ type: 'branch-update', branch: 'main', headSha: 'sha1', isRollback: true }]);
  });

  it('reports a branch that was deleted, once', async () => {
    const commits = [makeCommitItem('sha1')];
    known = new Set(['sha1']);
    serve(commits, { branches: { main: 'sha1', idea: 'sha1' } });
    start();
    await settle();
    serve(commits, { branches: { main: 'sha1' } });
    await nextPoll();
    await nextPoll();
    expect(received).toEqual([{ type: 'branch-update', branch: 'idea', headSha: 'sha1', isDeleted: true }]);
  });

  it('treats a room that is not on the server yet as empty and finds its first commit', async () => {
    vi.mocked(fetch).mockResolvedValue(answer({ code: 'ROOM_NOT_FOUND' }, 404));
    start(true);
    await settle();
    expect(received).toEqual([]);
    serve([makeCommitItem('sha1')]);
    await nextPoll();
    expect(received.map((msg) => msg.type)).toEqual(['commit']);
  });

  it('asks for the room again after a network error', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('network error'));
    start(true);
    await settle();
    serve([makeCommitItem('sha1')]);
    await nextPoll();
    expect(received.map((msg) => msg.type)).toEqual(['fullsync']);
  });

  it('dispatches nothing when the server fails', async () => {
    vi.mocked(fetch).mockResolvedValue(answer({}, 503));
    start();
    await settle();
    expect(received).toEqual([]);
    expect(fallback.isActive()).toBe(true);
  });

  it.each([
    [401, 'ROOM_PASSWORD_REQUIRED', 'PASSWORD_REQUIRED'],
    [403, 'FORBIDDEN', 'NOT_A_MEMBER'],
    [401, 'UNAUTHENTICATED', 'PRIVATE_ROOM'],
  ])('stops and tells the app when access is refused (%i)', async (status, code, reason) => {
    vi.mocked(fetch).mockResolvedValue(answer({ code }, status));
    start(true);
    await settle();
    await nextPoll();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fallback.isActive()).toBe(false);
    expect(onDenied).toHaveBeenCalledWith(reason);
  });

  it('ignores an answer that arrives after stop()', async () => {
    serve([makeCommitItem('sha1')]);
    start(true);
    fallback.stop();
    await settle();
    await nextPoll();
    expect(received).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not start a second request while one is running', async () => {
    vi.mocked(fetch).mockReturnValue(new Promise(() => {}));
    start();
    await nextPoll();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('stops and says so when the room has been deleted', async () => {
    vi.mocked(fetch).mockResolvedValue(answer({ code: 'ROOM_DELETED' }, 410));
    start();
    await settle();
    expect(onDenied).toHaveBeenCalledWith('ROOM_DELETED');
    expect(fallback.isActive()).toBe(false);
  });
});

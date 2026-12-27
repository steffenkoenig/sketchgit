import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/db/prisma', () => {
  const client = {
    $queryRaw: vi.fn(),
    deletedRoom: { findUnique: vi.fn() },
    room: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    commit: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    roomState: {
      findUnique: vi.fn(),
    },
    roomMembership: {
      findUnique: vi.fn(),
    },
  };
  // P088 – prismaRead/prismaWrite alias the same mock client.
  return { prisma: client, prismaRead: client, prismaWrite: client };
});

vi.mock('@/lib/auth', () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

vi.mock('@/lib/authTypes', () => ({
  getAuthSession: vi.fn().mockReturnValue(null),
}));

vi.mock('@/lib/export/canvasRenderer', () => ({
  renderToSVG: vi.fn().mockResolvedValue('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
  renderToPNG: vi.fn().mockResolvedValue(Buffer.from('PNG_BYTES')),
  renderToPDF: vi.fn().mockResolvedValue(new Uint8Array([0x25, 0x50, 0x44, 0x46])), // %PDF
}));

vi.mock('@/lib/sketchgit/git/canvasDelta', () => ({
  replayCanvasDelta: vi.fn().mockReturnValue('{"objects":[]}'),
}));

import { GET, POST } from './route';
import { prisma } from '@/lib/db/prisma';
import { NextRequest } from 'next/server';
import { CommitStorageType } from '@prisma/client';
import { renderToPDF, renderToPNG, renderToSVG } from '@/lib/export/canvasRenderer';
import { CanvasNotRenderableError, MAX_EXPORT_JSON_LENGTH } from '@/lib/export/renderableCanvas';
import { RenderQueueFullError } from '@/lib/export/renderQueue';

const mock = {
  roomFindUnique: prisma.room.findUnique as ReturnType<typeof vi.fn>,
  roomFindFirst: prisma.room.findFirst as ReturnType<typeof vi.fn>,
  commitFindUnique: prisma.commit.findUnique as ReturnType<typeof vi.fn>,
  commitFindFirst: prisma.commit.findFirst as ReturnType<typeof vi.fn>,
  queryRaw: prisma.$queryRaw as ReturnType<typeof vi.fn>,
  roomStateFindUnique: prisma.roomState.findUnique as ReturnType<typeof vi.fn>,
};

function makeRequest(roomId: string, query: Record<string, string> = {}) {
  const url = new URL(`http://localhost/api/rooms/${roomId}/export`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  return new NextRequest(url.toString());
}

function makePostRequest(roomId: string, body: unknown) {
  const url = new URL(`http://localhost/api/rooms/${roomId}/export`);
  return new NextRequest(url.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const ROOM_ID = 'room_abc';
const COMMIT_SHA = 'sha_001';
const CANVAS_JSON = { version: '5.3.1', objects: [], background: '#0a0a0f' };
// P085 – migrateCanvasJson() stamps schemaVersion on the legacy CANVAS_JSON
// fixture before it reaches the renderer.
const MIGRATED_CANVAS_JSON = { ...CANVAS_JSON, schemaVersion: 1 };
const SNAPSHOT_COMMIT = {
  sha: COMMIT_SHA,
  roomId: ROOM_ID,
  parentSha: null,
  canvasJson: { objects: [] },
  storageType: CommitStorageType.SNAPSHOT,
};

describe('GET /api/rooms/[roomId]/export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: resolveRoomId returns the canonical id; public room
    mock.roomFindFirst.mockResolvedValue({ id: ROOM_ID });
    mock.roomFindUnique.mockResolvedValue({ isPublic: true });
    // Default mock for $queryRaw used by resolveCommitCanvas
    (prisma.$queryRaw as any).mockResolvedValue([{
      sha: COMMIT_SHA,
      canvasJson: { objects: [{ type: 'rect' }] },
      storageType: 'SNAPSHOT'
    }]);
  });

  const params = Promise.resolve({ roomId: ROOM_ID });

  it('returns 422 for unknown format value', async () => {
    const req = makeRequest(ROOM_ID, { format: 'bmp' });
    const res = await GET(req, { params });
    expect(res.status).toBe(422);
  });

  it('returns 404 when sha is provided but commit is not found', async () => {
    mock.commitFindUnique.mockResolvedValue(null);
    const req = makeRequest(ROOM_ID, { sha: 'nonexistent' });
    const res = await GET(req, { params });
    expect(res.status).toBe(404);
  });

  it('returns 404 when room has no HEAD commit', async () => {
    mock.roomStateFindUnique.mockResolvedValue({ headSha: null });
    const req = makeRequest(ROOM_ID);
    const res = await GET(req, { params });
    expect(res.status).toBe(404);
  });

  it('returns PNG response with correct Content-Type for default format', async () => {
    mock.commitFindUnique.mockResolvedValue(SNAPSHOT_COMMIT);
    mock.queryRaw.mockResolvedValue([SNAPSHOT_COMMIT]);
    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA });
    const res = await GET(req, { params });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('content-disposition')).toContain('.png');
  });

  it('returns SVG response with correct Content-Type when format=svg', async () => {
    mock.commitFindUnique.mockResolvedValue(SNAPSHOT_COMMIT);
    mock.queryRaw.mockResolvedValue([SNAPSHOT_COMMIT]);
    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA, format: 'svg' });
    const res = await GET(req, { params });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml');
    expect(res.headers.get('content-disposition')).toContain('.svg');
  });

  it('returns PDF response with correct Content-Type when format=pdf', async () => {
    mock.commitFindUnique.mockResolvedValue(SNAPSHOT_COMMIT);
    mock.queryRaw.mockResolvedValue([SNAPSHOT_COMMIT]);
    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA, format: 'pdf' });
    const res = await GET(req, { params });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toContain('.pdf');
    expect(renderToPDF).toHaveBeenCalledOnce();
    expect(renderToPNG).not.toHaveBeenCalled();
    expect(renderToSVG).not.toHaveBeenCalled();
  });

  it('resolves HEAD commit when no sha is provided', async () => {
    mock.roomStateFindUnique.mockResolvedValue({ headSha: COMMIT_SHA });
    mock.queryRaw.mockResolvedValue([SNAPSHOT_COMMIT]);
    const req = makeRequest(ROOM_ID);
    const res = await GET(req, { params });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
  });

  it('returns 404 when commit sha belongs to a different room', async () => {
    mock.commitFindUnique.mockResolvedValue({ sha: COMMIT_SHA, roomId: 'other_room' });
    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA });
    const res = await GET(req, { params });
    expect(res.status).toBe(404);
  });

  it('returns 404 when room itself is not found', async () => {
    mock.roomFindFirst.mockResolvedValue(null);
    mock.roomFindUnique.mockResolvedValue(null);
    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA });
    const res = await GET(req, { params });
    expect(res.status).toBe(404);
  });

  it('returns 401 for private room when unauthenticated', async () => {
    mock.roomFindUnique.mockResolvedValue({ isPublic: false });
    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA });
    const res = await GET(req, { params });
    expect(res.status).toBe(401);
  });


  // ── P093: password protection ────────────────────────────────────────────────

  it('returns 401 PASSWORD_REQUIRED for a password-protected room without an unlock cookie', async () => {
    mock.roomFindUnique.mockResolvedValue({ isPublic: true, passwordHash: 'hash', ownerId: null });
    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA });
    const res = await GET(req, { params });
    expect(res.status).toBe(401);
    const body = await res.json() as { code: string };
    expect(body.code).toBe('ROOM_PASSWORD_REQUIRED');
  });

  it('allows a password-protected room through with a valid unlock cookie', async () => {
    mock.roomFindUnique.mockResolvedValue({ isPublic: true, passwordHash: 'hash', ownerId: null });
    mock.commitFindUnique.mockResolvedValue(SNAPSHOT_COMMIT);
    mock.queryRaw.mockResolvedValue([SNAPSHOT_COMMIT]);
    const { grantRoomUnlock, ROOM_UNLOCK_COOKIE_NAME } = await import('@/lib/server/roomPasswordCookie');
    const cookieValue = grantRoomUnlock(undefined, ROOM_ID);
    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA });
    req.cookies.set(ROOM_UNLOCK_COOKIE_NAME, cookieValue);
    const res = await GET(req, { params });
    expect(res.status).toBe(200);
  });

  it('allows the room owner into a password-protected room without an unlock cookie', async () => {
    mock.roomFindUnique.mockResolvedValue({ isPublic: true, passwordHash: 'hash', ownerId: 'usr_owner' });
    mock.commitFindUnique.mockResolvedValue(SNAPSHOT_COMMIT);
    mock.queryRaw.mockResolvedValue([SNAPSHOT_COMMIT]);

    // Set up owner session
    const { auth } = await import('@/lib/auth');
    const { getAuthSession } = await import('@/lib/authTypes');
    const session = { user: { id: 'usr_owner' } };
    (auth as any).mockResolvedValueOnce(session);
    (getAuthSession as any).mockReturnValueOnce(session);

    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA });
    const res = await GET(req, { params });
    expect(res.status).toBe(200);
  });

  // ── P070: Cache-Control headers ─────────────────────────────────────────────

  it('lets the browser keep an export of a commit, but check it on each use', async () => {
    mock.commitFindUnique.mockResolvedValue(SNAPSHOT_COMMIT);
    mock.queryRaw.mockResolvedValue([SNAPSHOT_COMMIT]);
    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA });
    const res = await GET(req, { params });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-cache');
    expect(res.headers.get('etag')).toBe(`"${COMMIT_SHA}"`);
  });

  it('returns no-store Cache-Control header when sha is omitted (HEAD)', async () => {
    mock.roomStateFindUnique.mockResolvedValue({ headSha: COMMIT_SHA });
    mock.queryRaw.mockResolvedValue([SNAPSHOT_COMMIT]);
    const req = makeRequest(ROOM_ID);
    const res = await GET(req, { params });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('returns 304 Not Modified when If-None-Match matches the sha', async () => {
    const req = makeRequest(ROOM_ID, { sha: COMMIT_SHA });
    req.headers.set('if-none-match', `"${COMMIT_SHA}"`);
    const res = await GET(req, { params });
    expect(res.status).toBe(304);
  });
});

// ── POST /api/rooms/[roomId]/export ─────────────────────────────────────────

describe('POST /api/rooms/[roomId]/export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const params = Promise.resolve({ roomId: ROOM_ID });

  it('returns PNG when format=png (default)', async () => {
    const req = makePostRequest(ROOM_ID, { canvasJson: CANVAS_JSON, format: 'png' });
    const res = await POST(req, { params });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(res.headers.get('content-disposition')).toContain('.png');
    expect(renderToPNG).toHaveBeenCalledOnce();
    expect(renderToPNG).toHaveBeenCalledWith(MIGRATED_CANVAS_JSON, 'dark');
  });

  it('returns SVG when format=svg', async () => {
    const req = makePostRequest(ROOM_ID, { canvasJson: CANVAS_JSON, format: 'svg' });
    const res = await POST(req, { params });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml');
    expect(res.headers.get('content-disposition')).toContain('.svg');
    expect(renderToSVG).toHaveBeenCalledOnce();
    expect(renderToSVG).toHaveBeenCalledWith(MIGRATED_CANVAS_JSON, 'dark');
  });

  it('returns PDF when format=pdf', async () => {
    const req = makePostRequest(ROOM_ID, { canvasJson: CANVAS_JSON, format: 'pdf' });
    const res = await POST(req, { params });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toContain('.pdf');
    expect(renderToPDF).toHaveBeenCalledOnce();
    expect(renderToPDF).toHaveBeenCalledWith(MIGRATED_CANVAS_JSON, 'dark');
  });

  it('passes theme to renderer', async () => {
    const req = makePostRequest(ROOM_ID, { canvasJson: CANVAS_JSON, format: 'svg', theme: 'light' });
    const res = await POST(req, { params });
    expect(res.status).toBe(200);
    expect(renderToSVG).toHaveBeenCalledWith(MIGRATED_CANVAS_JSON, 'light');
  });

  it('returns no-store Cache-Control (POST responses are never immutable)', async () => {
    const req = makePostRequest(ROOM_ID, { canvasJson: CANVAS_JSON, format: 'png' });
    const res = await POST(req, { params });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('P085: returns 422 SCHEMA_VERSION_TOO_NEW when canvasJson schemaVersion exceeds the current version', async () => {
    const req = makePostRequest(ROOM_ID, {
      canvasJson: { ...CANVAS_JSON, schemaVersion: 999 },
      format: 'png',
    });
    const res = await POST(req, { params });
    expect(res.status).toBe(422);
    const json = await res.json() as { code: string };
    expect(json.code).toBe('SCHEMA_VERSION_TOO_NEW');
    expect(renderToPNG).not.toHaveBeenCalled();
  });

  it('returns 413 when the body exceeds the size limit', async () => {
    const canvasJson = { ...CANVAS_JSON, padding: 'x'.repeat(MAX_EXPORT_JSON_LENGTH + 2048) };
    const res = await POST(makePostRequest(ROOM_ID, { canvasJson }), { params });
    expect(res.status).toBe(413);
    expect(renderToPNG).not.toHaveBeenCalled();
  });

  it.each([
    ['422 when the canvas exceeds the render limits', new CanvasNotRenderableError('too many objects'), 422],
    ['503 when too many exports are running', new RenderQueueFullError(), 503],
    ['500 when rendering fails', new Error('internal detail'), 500],
  ])('returns %s', async (_name, error, status) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(renderToPNG).mockRejectedValueOnce(error);
    const res = await POST(makePostRequest(ROOM_ID, { canvasJson: CANVAS_JSON }), { params });
    expect(res.status).toBe(status);
    expect(await res.text()).not.toContain('internal detail');
  });

  it('returns 400 for invalid JSON body', async () => {
    const url = new URL(`http://localhost/api/rooms/${ROOM_ID}/export`);
    const req = new NextRequest(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not-json',
    });
    const res = await POST(req, { params });
    expect(res.status).toBe(400);
  });

  it('returns 422 for missing canvasJson field', async () => {
    const req = makePostRequest(ROOM_ID, { format: 'png' });
    const res = await POST(req, { params });
    expect(res.status).toBe(422);
  });

  it('returns 422 for invalid format value', async () => {
    const req = makePostRequest(ROOM_ID, { canvasJson: CANVAS_JSON, format: 'bmp' });
    const res = await POST(req, { params });
    expect(res.status).toBe(422);
  });

  it('returns 422 when canvasJson lacks the objects array', async () => {
    const req = makePostRequest(ROOM_ID, { canvasJson: { version: '5.3.1' }, format: 'png' });
    const res = await POST(req, { params });
    expect(res.status).toBe(422);
  });

  it('succeeds even when room does not exist in database (no DB lookup performed)', async () => {
    // Deliberately leave all prisma mocks returning null/undefined — if the
    // POST handler accidentally queries the DB it would fail or return wrong data.
    const req = makePostRequest(ROOM_ID, { canvasJson: CANVAS_JSON, format: 'png' });
    const res = await POST(req, { params });
    expect(res.status).toBe(200);
    expect(mock.roomFindFirst).not.toHaveBeenCalled();
    expect(mock.roomFindUnique).not.toHaveBeenCalled();
    expect(mock.commitFindUnique).not.toHaveBeenCalled();
    expect(mock.roomStateFindUnique).not.toHaveBeenCalled();
  });

  it('uses the roomId from the URL path in the Content-Disposition filename', async () => {
    const req = makePostRequest(ROOM_ID, { canvasJson: CANVAS_JSON, format: 'png' });
    const res = await POST(req, { params });
    expect(res.headers.get('content-disposition')).toContain(`canvas-${ROOM_ID}`);
  });

  it('returns 500 EXPORT_FAILED when the canvas renderer throws an error', async () => {
    vi.mocked(renderToPNG).mockRejectedValueOnce(new Error('Canvas rendering failed'));
    const req = makePostRequest(ROOM_ID, { canvasJson: CANVAS_JSON, format: 'png' });
    const res = await POST(req, { params });
    expect(res.status).toBe(500);
    const json = await res.json() as { code: string };
    expect(json.code).toBe('EXPORT_FAILED');
  });
});

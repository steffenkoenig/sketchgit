import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/auth', () => ({ auth: vi.fn(async () => null) }));
vi.mock('@/lib/db/roomRepository', () => ({
  checkRoomAccess: vi.fn(), ensureRoom: vi.fn(), isRoomDeleted: vi.fn(), resolveRoomId: vi.fn(async (id: string) => (id === 'my-slug' ? 'room_1' : null)),
}));
vi.mock('@/lib/db/commentRepository', () => ({
  addComment: vi.fn(), listComments: vi.fn(async () => []), resolveComment: vi.fn(), deleteComment: vi.fn(),
}));
vi.mock('@/lib/server/wsRoomBroadcaster', () => ({ broadcastToRoom: vi.fn() }));

import { GET, POST } from './route';
import { DELETE, PATCH } from './[commentId]/route';
import { auth } from '@/lib/auth';
import { checkRoomAccess, ensureRoom } from '@/lib/db/roomRepository';
import { addComment, deleteComment, listComments, resolveComment } from '@/lib/db/commentRepository';
import { broadcastToRoom } from '@/lib/server/wsRoomBroadcaster';

const request = (method: string, body?: object) =>
  new NextRequest('http://localhost/api/rooms/my-slug/comments', { method, body: body && JSON.stringify(body) });
const room = (roomId = 'my-slug') => ({ params: Promise.resolve({ roomId }) });
const one = { params: Promise.resolve({ roomId: 'my-slug', commentId: 'c1' }) };
const valid = { x: 10, y: -20.5, text: '  Hello ', guestName: 'Bert' };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(checkRoomAccess).mockResolvedValue({ allowed: true, role: 'EDITOR' });
  vi.mocked(addComment).mockResolvedValue({ id: 'c1' } as never);
  vi.mocked(resolveComment).mockResolvedValue(true);
  vi.mocked(deleteComment).mockResolvedValue(true);
});

describe('comments of a room', () => {
  it('saves a comment and tells the room', async () => {
    expect((await POST(request('POST', valid), room())).status).toBe(201);
    expect(addComment).toHaveBeenCalledWith('room_1', { x: 10, y: -20.5, text: 'Hello', guestName: 'Bert', authorId: null });
    expect(broadcastToRoom).toHaveBeenCalledWith('room_1', { type: 'comments-changed' });
  });

  it('takes the author from the session, not from the request', async () => {
    vi.mocked(auth).mockResolvedValueOnce({ user: { id: 'anna' } } as never);
    await POST(request('POST', { ...valid, authorId: 'somebody-else' }), room());
    expect(addComment).toHaveBeenCalledWith('room_1', expect.objectContaining({ authorId: 'anna' }));
  });

  it.each([
    ['no text', { ...valid, text: '   ' }],
    ['a long text', { ...valid, text: 'a'.repeat(1001) }],
    ['no place', { text: 'a' }],
    ['a place far away', { ...valid, x: 1e9 }],
  ])('refuses %s', async (_name, body) => {
    expect((await POST(request('POST', body), room())).status).toBe(422);
    expect(addComment).not.toHaveBeenCalled();
  });

  it('says when the room is full or the comment to answer is gone', async () => {
    vi.mocked(addComment).mockResolvedValueOnce('full').mockResolvedValueOnce('no-parent');
    expect((await POST(request('POST', valid), room())).status).toBe(409);
    expect((await POST(request('POST', valid), room())).status).toBe(404);
    expect(broadcastToRoom).not.toHaveBeenCalled();
  });

  it('lets viewers read, but not write, resolve or delete', async () => {
    vi.mocked(checkRoomAccess).mockResolvedValue({ allowed: true, role: 'VIEWER' });
    expect((await GET(request('GET'), room())).status).toBe(200);
    expect((await POST(request('POST', valid), room())).status).toBe(403);
    expect((await PATCH(request('PATCH', { isResolved: true }), one)).status).toBe(403);
    expect((await DELETE(request('DELETE'), one)).status).toBe(403);
    for (const change of [ensureRoom, addComment, resolveComment, deleteComment]) expect(change).not.toHaveBeenCalled();
  });

  it('shows nothing to somebody without access', async () => {
    vi.mocked(checkRoomAccess).mockResolvedValue({ allowed: false, reason: 'PASSWORD_REQUIRED' });
    expect((await GET(request('GET'), room())).status).toBe(401);
    vi.mocked(checkRoomAccess).mockResolvedValue({ allowed: false, reason: 'NOT_A_MEMBER' });
    expect((await GET(request('GET'), room())).status).toBe(403);
    expect((await GET(request('GET'), room('not a room!'))).status).toBe(404);
    expect(listComments).not.toHaveBeenCalled();
  });

  it('resolves and deletes a comment of this room only', async () => {
    expect((await PATCH(request('PATCH', { isResolved: true }), one)).status).toBe(204);
    expect(resolveComment).toHaveBeenCalledWith('room_1', 'c1', true);
    expect((await DELETE(request('DELETE'), one)).status).toBe(204);
    expect(deleteComment).toHaveBeenCalledWith('room_1', 'c1');
    expect(broadcastToRoom).toHaveBeenCalledTimes(2);
    vi.mocked(deleteComment).mockResolvedValue(false);
    expect((await DELETE(request('DELETE'), one)).status).toBe(404);
  });
});

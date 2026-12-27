import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/auth', () => ({ auth: vi.fn(async () => null) }));
vi.mock('@/lib/db/roomRepository', () => ({
  checkRoomAccess: vi.fn(), resolveRoomId: vi.fn(async (id: string) => id),
  appendRoomEvent: vi.fn(async () => undefined),
  deleteBranch: vi.fn(), rollbackBranch: vi.fn(),
}));
vi.mock('@/lib/server/wsRoomBroadcaster', () => ({
  broadcastToRoom: vi.fn(), updateWsClientState: vi.fn(), schedulePresenceBroadcast: vi.fn(),
}));

import { POST } from './route';
import { appendRoomEvent, checkRoomAccess, deleteBranch, rollbackBranch } from '@/lib/db/roomRepository';
import { broadcastToRoom } from '@/lib/server/wsRoomBroadcaster';

const post = (isRollback: boolean, isDeleted?: boolean) =>
  POST(
    new NextRequest('http://localhost/api/rooms/room_1/branch', {
      method: 'POST',
      body: JSON.stringify({ type: 'branch-update', clientId: 'me', branch: 'main', headSha: 'abc12345', isRollback, isDeleted }),
    }),
    { params: Promise.resolve({ roomId: 'room_1' }) },
  );

describe('POST /api/rooms/[roomId]/branch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checkRoomAccess).mockResolvedValue({ allowed: true, role: 'EDITOR' });
    vi.mocked(rollbackBranch).mockResolvedValue(true);
  });

  it('stores a rollback', async () => {
    expect((await post(true)).status).toBe(204);
    expect(rollbackBranch).toHaveBeenCalledWith('room_1', 'main', 'abc12345');
  });

  it('stores nothing when somebody only switches branches', async () => {
    expect((await post(false)).status).toBe(204);
    expect(rollbackBranch).not.toHaveBeenCalled();
  });

  it('refuses a rollback for somebody who may only read', async () => {
    vi.mocked(checkRoomAccess).mockResolvedValue({ allowed: true, role: 'VIEWER' });
    expect((await post(true)).status).toBe(403);
    expect(rollbackBranch).not.toHaveBeenCalled();
  });

  it('tells nobody about a rollback the room cannot make', async () => {
    vi.mocked(rollbackBranch).mockResolvedValue(false);
    expect((await post(true)).status).toBe(422);
    expect(broadcastToRoom).not.toHaveBeenCalled();
  });

  it('deletes a branch and tells the others', async () => {
    vi.mocked(deleteBranch).mockResolvedValue(true);
    expect((await post(false, true)).status).toBe(204);
    expect(deleteBranch).toHaveBeenCalledWith('room_1', 'main');
    expect(broadcastToRoom).toHaveBeenCalledWith('room_1', expect.objectContaining({ isDeleted: true }), 'me');
    expect(appendRoomEvent).toHaveBeenCalledWith('room_1', 'BRANCH_DELETE', null, { branch: 'main' });
  });

  it('tells nobody about a branch that cannot be deleted', async () => {
    vi.mocked(deleteBranch).mockResolvedValue(false);
    expect((await post(false, true)).status).toBe(422);
    expect(broadcastToRoom).not.toHaveBeenCalled();
  });

  it('lets nobody delete a branch who may only read', async () => {
    vi.mocked(checkRoomAccess).mockResolvedValue({ allowed: true, role: 'VIEWER' });
    expect((await post(false, true)).status).toBe(403);
    expect(deleteBranch).not.toHaveBeenCalled();
  });
});

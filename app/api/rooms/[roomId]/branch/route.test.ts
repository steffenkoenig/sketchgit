import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/auth', () => ({ auth: vi.fn(async () => null) }));
vi.mock('@/lib/db/roomRepository', () => ({
  checkRoomAccess: vi.fn(),
  appendRoomEvent: vi.fn(async () => undefined),
  rollbackBranch: vi.fn(),
}));
vi.mock('@/lib/server/wsRoomBroadcaster', () => ({
  broadcastToRoom: vi.fn(), updateWsClientState: vi.fn(), schedulePresenceBroadcast: vi.fn(),
}));

import { POST } from './route';
import { checkRoomAccess, rollbackBranch } from '@/lib/db/roomRepository';
import { broadcastToRoom } from '@/lib/server/wsRoomBroadcaster';

const post = (isRollback: boolean) =>
  POST(
    new NextRequest('http://localhost/api/rooms/room_1/branch', {
      method: 'POST',
      body: JSON.stringify({ type: 'branch-update', clientId: 'me', branch: 'main', headSha: 'abc12345', isRollback }),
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
});

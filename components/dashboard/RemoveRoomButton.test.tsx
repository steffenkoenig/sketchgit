// @vitest-environment jsdom
import { screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest';
import { RemoveRoomButton } from './RemoveRoomButton';
import { forgetRoom } from '@/lib/sketchgit/localData';
import { renderWithMessages } from '@/lib/test/renderWithMessages';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/lib/sketchgit/localData', () => ({ forgetRoom: vi.fn() }));

beforeAll(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});

function open(action: 'delete' | 'leave') {
  renderWithMessages(
    <RemoveRoomButton roomId="room-1" slug="kitchen" title="Kitchen" action={action} memberCount={3} />,
  );
  const verb = action === 'delete' ? 'Delete' : 'Leave';
  fireEvent.click(screen.getByRole('button', { name: `${verb} “Kitchen”` }));
  return screen.getByRole('dialog');
}

describe('RemoveRoomButton', () => {
  const mockFetch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('says what deleting means for the others, then deletes and forgets the drawing here', async () => {
    mockFetch.mockResolvedValue({ ok: true });
    const dialog = open('delete');
    expect(dialog.textContent).toContain('3 people have access.');
    expect(dialog.textContent).toContain('disappears for everybody');
    expect(mockFetch).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete drawing' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(mockFetch).toHaveBeenCalledWith('/api/rooms/room-1', { method: 'DELETE' });
    expect(forgetRoom).toHaveBeenCalledWith('room-1');
    expect(forgetRoom).toHaveBeenCalledWith('kitchen');
  });

  it('keeps the card and says why when deleting fails', async () => {
    mockFetch.mockResolvedValue({ ok: false });
    const dialog = open('delete');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete drawing' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The drawing could not be deleted.');
    expect(forgetRoom).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('leaves without removing what is drawn on this device', async () => {
    mockFetch.mockResolvedValue({ ok: true });
    fireEvent.click(within(open('leave')).getByRole('button', { name: 'Leave drawing' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(mockFetch).toHaveBeenCalledWith('/api/rooms/room-1/members/me', { method: 'DELETE' });
    expect(forgetRoom).not.toHaveBeenCalled();
  });

  it('does nothing after Cancel', () => {
    const dialog = open('delete') as HTMLDialogElement;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(dialog.open).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

// @vitest-environment jsdom
import { screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RenameRoomButton } from './RenameRoomButton';
import { renderWithMessages } from '@/lib/test/renderWithMessages';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));

function open() {
  renderWithMessages(<RenameRoomButton roomId="room-1" currentName="Kitchen" title="Kitchen" />);
  fireEvent.click(screen.getByRole('button', { name: 'Rename “Kitchen”' }));
  return screen.getByLabelText('Name') as HTMLInputElement;
}

describe('RenameRoomButton', () => {
  const mockFetch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('saves the name with Enter and gives the focus back', async () => {
    mockFetch.mockResolvedValue({ ok: true });
    const input = open();
    expect(input.value).toBe('Kitchen');
    fireEvent.change(input, { target: { value: 'Küche' } });
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(mockFetch).toHaveBeenCalledWith('/api/rooms/room-1', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({ name: 'Küche' }),
    }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename “Kitchen”' }));
  });

  it('cancels with Escape without asking the server', () => {
    fireEvent.keyDown(open(), { key: 'Escape' });
    expect(screen.queryByLabelText('Name')).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename “Kitchen”' }));
  });

  it.each([
    ['the server refuses', () => mockFetch.mockResolvedValue({ ok: false }), 'The name could not be saved.'],
    ['there is no connection', () => mockFetch.mockRejectedValue(new Error('offline')), 'No connection. Please try again.'],
  ])('says so when %s, and keeps the field', async (_case, arrange, text) => {
    arrange();
    const input = open();
    fireEvent.submit(input.closest('form')!);
    expect((await screen.findByRole('alert')).textContent).toBe(text);
    expect(refresh).not.toHaveBeenCalled();
  });
});

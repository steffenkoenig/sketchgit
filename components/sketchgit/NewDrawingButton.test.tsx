// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { useSession } from 'next-auth/react';
import { NewDrawingButton } from './NewDrawingButton';
import en from '../../messages/en.json';

vi.mock('next-auth/react', () => ({ useSession: vi.fn() }));

function click(status: string, init: MouseEventInit = {}) {
  vi.mocked(useSession).mockReturnValue({ status } as ReturnType<typeof useSession>);
  const call = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <NewDrawingButton call={call} />
    </NextIntlClientProvider>,
  );
  const link = screen.getByRole('link', { name: 'New drawing' });
  expect(link.getAttribute('href')).toBe('/?new=1');
  const wasFollowed = fireEvent.click(link, init);
  return { call, wasFollowed };
}

describe('NewDrawingButton', () => {
  afterEach(cleanup);

  it('asks before leaving when not signed in', () => {
    const { call, wasFollowed } = click('unauthenticated');
    expect(wasFollowed).toBe(false);
    expect(call).toHaveBeenCalledWith('askNewDrawing', { message: en.newDrawing.message, confirmLabel: 'New drawing' });
  });

  it('is an ordinary link for somebody who is signed in', () => {
    const { call, wasFollowed } = click('authenticated');
    expect(wasFollowed).toBe(true);
    expect(call).not.toHaveBeenCalled();
  });

  it('does not ask when the drawing opens in another tab', () => {
    const { call } = click('unauthenticated', { ctrlKey: true });
    expect(call).not.toHaveBeenCalled();
  });
});

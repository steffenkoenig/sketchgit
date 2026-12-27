// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { isNewDrawingAddress, settleNewDrawingAddress } from './newDrawing';

const visit = (path: string) => window.history.replaceState({}, '', path);
const address = () => window.location.pathname + window.location.search;

describe('new drawing address', () => {
  beforeEach(() => visit('/'));

  it('asks for a new drawing with ?new=1', () => {
    visit('/?new=1');
    expect(isNewDrawingAddress()).toBe(true);
  });

  it('lets a room in the address win', () => {
    visit('/?new=1&room=abc&branch=main');
    expect(isNewDrawingAddress()).toBe(false);
    settleNewDrawingAddress('abc');
    expect(address()).toBe('/?room=abc&branch=main');
  });

  it('replaces the request with the room, so a reload stays there', () => {
    visit('/?new=1&branch=old');
    settleNewDrawingAddress('fresh-id');
    expect(address()).toBe('/?room=fresh-id');
    expect(isNewDrawingAddress()).toBe(false);
  });

  it('leaves other addresses alone', () => {
    visit('/?branch=feat');
    settleNewDrawingAddress('abc');
    expect(address()).toBe('/?branch=feat');
  });
});

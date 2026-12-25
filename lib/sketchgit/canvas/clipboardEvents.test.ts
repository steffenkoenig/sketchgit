// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listenToClipboard } from './clipboardEvents';
import { CLIPBOARD_TYPE } from './copies';

const COPIED = { objects: [{ type: 'Rect', left: 10 }], bounds: { left: 10, top: 10, width: 5, height: 5 } };

const canvas = {
  copySelection: vi.fn(),
  deleteSelection: vi.fn(),
  addCopies: vi.fn(),
  insertImages: vi.fn(),
  getView: () => ({ left: 0, top: 0, width: 1000, height: 1000 }),
};
let clipboard: Map<string, string>;
let files: File[];
let stop: () => void;

function fire(type: string, target: EventTarget = document.body): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const clipboardData = {
    files,
    setData: (key: string, value: string) => clipboard.set(key, value),
    getData: (key: string) => clipboard.get(key) ?? '',
  };
  target.dispatchEvent(Object.assign(event, { clipboardData }));
  return event;
}

const offsets = () => canvas.addCopies.mock.calls.map(([, by]) => (by as { x: number }).x);

describe('listenToClipboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    canvas.copySelection.mockReturnValue(COPIED);
    clipboard = new Map();
    files = [];
    document.body.className = '';
    document.body.innerHTML = '<input /><div role="dialog"><button>OK</button></div><p>Text</p>';
    stop = listenToClipboard(canvas);
  });
  afterEach(() => {
    window.getSelection()?.removeAllRanges();
    stop();
  });

  it('pastes a copy beside the original, and the next one further away', () => {
    expect(fire('copy').defaultPrevented).toBe(true);
    fire('paste');
    fire('paste');
    expect(canvas.addCopies).toHaveBeenCalledWith(COPIED.objects, { x: 24, y: 24 });
    expect(offsets()).toEqual([24, 48]);
    expect(canvas.deleteSelection).not.toHaveBeenCalled();
  });

  it('puts what was cut back in its place', () => {
    fire('cut');
    expect(canvas.deleteSelection).toHaveBeenCalledOnce();
    fire('paste');
    expect(offsets()).toEqual([0]);
  });

  it('pastes objects from another tab in the same place', () => {
    clipboard.set(CLIPBOARD_TYPE, JSON.stringify(COPIED));
    fire('paste');
    expect(offsets()).toEqual([0]);
  });

  it('leaves the clipboard alone when nothing is selected or something else is in it', () => {
    canvas.copySelection.mockReturnValue(null);
    expect(fire('copy').defaultPrevented).toBe(false);
    expect(fire('paste').defaultPrevented).toBe(false);
    expect(clipboard.size).toBe(0);
    expect(canvas.addCopies).not.toHaveBeenCalled();
  });

  it('does not interfere with text fields, dialogs and marked text', () => {
    fire('copy', document.querySelector('input')!);
    fire('cut', document.querySelector('[role=dialog] button')!);
    window.getSelection()?.selectAllChildren(document.querySelector('p')!);
    fire('copy');
    expect(clipboard.size).toBe(0);
    expect(canvas.deleteSelection).not.toHaveBeenCalled();
  });

  it('lets a viewer copy, but not change the drawing', () => {
    document.body.classList.add('role-viewer');
    fire('cut');
    expect(clipboard.size).toBe(0);
    fire('copy');
    fire('paste');
    expect(clipboard.size).toBe(1);
    expect(canvas.deleteSelection).not.toHaveBeenCalled();
    expect(canvas.addCopies).not.toHaveBeenCalled();
  });

  it('pastes a picture', () => {
    const picture = new File(['x'], 'a.png', { type: 'image/png' });
    files = [new File(['x'], 'a.txt', { type: 'text/plain' }), picture];
    expect(fire('paste').defaultPrevented).toBe(true);
    expect(canvas.insertImages).toHaveBeenCalledExactlyOnceWith([picture]);
  });

  it('stops listening', () => {
    stop();
    fire('copy');
    expect(clipboard.size).toBe(0);
  });
});

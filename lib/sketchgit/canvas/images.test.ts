// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { acceptDrops, chooseImages, fitInto, isImage, MAX_IMAGE_LENGTH, shrinkImage } from './images';

const png = new File(['x'], 'a.png', { type: 'image/png' });
const text = new File(['x'], 'a.txt', { type: 'text/plain' });

describe('fitInto', () => {
  it('keeps the proportions and never enlarges', () => {
    expect(fitInto(4000, 2000, 1000)).toEqual({ width: 1000, height: 500 });
    expect(fitInto(30, 20, 1000)).toEqual({ width: 30, height: 20 });
    expect(fitInto(10_000, 1, 100)).toEqual({ width: 100, height: 1 });
  });
});

describe('shrinkImage', () => {
  /** Characters per pixel, so that a smaller picture gets shorter like a real one. */
  let density: Record<string, number>;
  let alpha: number;
  let decode: () => Promise<void>;

  beforeEach(() => {
    density = { 'image/png': 4, 'image/jpeg': 0.5 };
    alpha = 255;
    decode = () => Promise.resolve();
    vi.stubGlobal('Image', class { naturalWidth = 3200; naturalHeight = 1600; src = ''; decode = () => decode(); });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(), getImageData: () => ({ data: [0, 0, 0, alpha] }),
    } as unknown as RenderingContext);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement, type = '', q = 1) {
      return `${type} ${this.width}`.padEnd(this.width * this.height * density[type] * (q as number));
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps a small picture as PNG', async () => {
    density['image/png'] = 0.1;
    expect((await shrinkImage(png)).trim()).toBe('image/png 1600');
  });

  it('turns a photo into a JPEG that fits', async () => {
    const url = await shrinkImage(png);
    expect(url).toMatch(/^image\/jpeg/);
    expect(url.length).toBeLessThanOrEqual(MAX_IMAGE_LENGTH);
  });

  it('makes a transparent picture smaller instead of filling it with black', async () => {
    alpha = 0;
    const url = await shrinkImage(png);
    expect(url).toMatch(/^image\/png/);
    expect(url.length).toBeLessThanOrEqual(MAX_IMAGE_LENGTH);
  });

  it('says so when a picture is too large or cannot be read', async () => {
    density = { 'image/png': 100, 'image/jpeg': 100 };
    await expect(shrinkImage(png)).rejects.toThrow('pictureTooLarge');
    decode = () => Promise.reject(new Error('broken'));
    await expect(shrinkImage(png)).rejects.toThrow('pictureUnreadable');
  });
});

describe('chooseImages', () => {
  it.each([['change', [png]], ['cancel', []]])('answers after %s', async (event, expected) => {
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
      Object.defineProperty(this, 'files', { value: expected });
      this.dispatchEvent(new Event(event));
    });
    expect(await chooseImages()).toEqual(expected);
    vi.restoreAllMocks();
  });
});

describe('acceptDrops', () => {
  const fire = (type: string, types: string[], files: File[] = []) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { dataTransfer: { types, files } });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const element = document.createElement('div');

  it('takes the pictures among dropped files and leaves other drags alone', () => {
    const onDrop = vi.fn();
    const stop = acceptDrops(element, onDrop);
    expect(fire('dragover', ['Files'])).toBe(true);
    expect(fire('dragover', ['text/plain'])).toBe(false);
    expect(fire('drop', ['text/plain'])).toBe(false);
    expect(onDrop).not.toHaveBeenCalled();
    expect(fire('drop', ['Files'], [text, png])).toBe(true);
    expect(onDrop).toHaveBeenCalledExactlyOnceWith([png], expect.anything(), [text]);
    stop();
    expect(fire('drop', ['Files'], [png])).toBe(false);
  });

  it('recognises pictures', () => expect([png, text].map(isImage)).toEqual([true, false]));
});

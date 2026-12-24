// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { withStyleNonce } from './styleNonce';

const createdStyle = async () => document.createElement('style');

describe('withStyleNonce', () => {
  afterEach(() => { document.head.innerHTML = ''; });

  it('gives new style elements the nonce of the page, only while rendering', async () => {
    const script = document.createElement('script');
    script.setAttribute('nonce', 'abc');
    script.nonce = 'abc';
    document.head.append(script);

    const [first, second] = await Promise.all([withStyleNonce(createdStyle), withStyleNonce(createdStyle)]);
    expect([first.nonce, second.nonce]).toEqual(['abc', 'abc']);
    await expect(withStyleNonce(() => Promise.reject(new Error('failed')))).rejects.toThrow('failed');
    expect(Object.hasOwn(document, 'createElement')).toBe(false);
    expect((await createdStyle()).nonce).toBeFalsy();
  });

  it('works on a page without a nonce', async () => {
    expect((await withStyleNonce(createdStyle)).nonce).toBeFalsy();
  });
});

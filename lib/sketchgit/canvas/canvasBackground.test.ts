// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { BACKGROUND_PRESETS, backgroundForTheme, isHexColor, isLightBackground } from './canvasBackground';

afterEach(() => document.documentElement.classList.remove('theme-light'));

describe('canvas background', () => {
  it('knows which presets need dark ink', () => {
    const light = BACKGROUND_PRESETS.filter(({ color }) => isLightBackground(color)).map(({ name }) => name);
    expect(light).toEqual(['white', 'paper']);
  });

  it('judges by how bright a colour looks, not by its numbers', () => {
    expect(isLightBackground('#00ff00')).toBe(true);
    expect(isLightBackground('#0000ff')).toBe(false);
  });

  it('treats anything but a plain hex colour as unknown', () => {
    for (const value of [undefined, null, 'white', '#fff', { type: 'linear' }]) {
      expect(isHexColor(value)).toBe(false);
      expect(isLightBackground(value)).toBe(false);
    }
  });

  it('follows the theme of the page for a new drawing', () => {
    expect(backgroundForTheme()).toBe('#0a0a0f');
    document.documentElement.classList.add('theme-light');
    expect(backgroundForTheme()).toBe('#ffffff');
  });
});

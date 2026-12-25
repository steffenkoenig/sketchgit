/**
 * The background of a drawing. It is part of the drawing, not of the app's theme: everybody in the
 * room and every export sees the same one.
 */

export const DARK_BACKGROUND = '#0a0a0f';
export const LIGHT_BACKGROUND = '#ffffff';

/** Backgrounds offered in the menu. The names are keys of the `canvasBackground` messages. */
export const BACKGROUND_PRESETS = [
  { name: 'dark', color: DARK_BACKGROUND },
  { name: 'white', color: LIGHT_BACKGROUND },
  { name: 'paper', color: '#fdf6e3' },
  { name: 'blueprint', color: '#10243e' },
] as const;

/** Stroke and fill a new drawing starts with, chosen to be visible on the background. */
export const DEFAULT_INK = {
  dark: { stroke: '#e2e2ef', fill: '#1a1a2e' },
  light: { stroke: '#1e1e2e', fill: '#dbeafe' },
} as const;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
/** Relative luminance at which black and white text have the same contrast (WCAG). */
const LUMINANCE_THRESHOLD = 0.179;

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value);
}

/** True when dark ink reads better on this background than light ink. */
export function isLightBackground(color: unknown): boolean {
  if (!isHexColor(color)) return false;
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > LUMINANCE_THRESHOLD;
}

/** Background of a new drawing: follows the theme the page is shown in. */
export function backgroundForTheme(): string {
  return document.documentElement.classList.contains('theme-light') ? LIGHT_BACKGROUND : DARK_BACKGROUND;
}

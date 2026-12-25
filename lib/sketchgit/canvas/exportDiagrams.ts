/**
 * Diagrams drawn before their labels became SVG text contain HTML, which the server cannot draw: an
 * export showed the boxes without any words. They are drawn again for the export only, so exporting
 * does not change the drawing.
 */
import { isHexColor, isLightBackground } from './canvasBackground';
import { renderMermaidToDataUrl } from './mermaidRenderer';

type Json = Record<string, unknown>;
type Theme = 'dark' | 'default';

const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const sizeIn = (svg: string, name: string): number =>
  Number(new RegExp(`^[^>]*\\s${name}="([\\d.]+)"`).exec(svg)?.[1]);

/** The text of an SVG data URL, or '' when it is something else. */
function svgOf(src: unknown): string {
  if (typeof src !== 'string' || !src.startsWith('data:image/svg+xml')) return '';
  try {
    return decodeURIComponent(src.slice(src.indexOf(',') + 1));
  } catch {
    return '';
  }
}

async function redraw(diagram: Json, theme: Theme): Promise<Json> {
  const src = await renderMermaidToDataUrl(String(diagram._mermaidCode), theme);
  const svg = svgOf(src);
  const width = sizeIn(svg, 'width');
  const height = sizeIn(svg, 'height');
  if (!src || !(width > 0) || !(height > 0)) return diagram;
  // Text can need a little more or less room than HTML. The diagram keeps its place and size.
  const scale = (key: string, before: unknown, now: number) =>
    (Number(diagram[key] ?? 1) * Number(before ?? now)) / now;
  return {
    ...diagram,
    src,
    width,
    height,
    scaleX: scale('scaleX', diagram.width, width),
    scaleY: scale('scaleY', diagram.height, height),
  };
}

async function convert(value: unknown, theme: Theme): Promise<unknown> {
  if (!isJson(value)) return value;
  if (Array.isArray(value.objects)) {
    const objects: unknown[] = [];
    // One after the other: mermaid cannot draw two diagrams at the same time.
    for (const child of value.objects) objects.push(await convert(child, theme));
    return { ...value, objects };
  }
  const isOldDiagram = value._isMermaid && value._mermaidCode && svgOf(value.src).includes('<foreignObject');
  return isOldDiagram ? redraw(value, theme) : value;
}

/**
 * The drawing with every diagram in a form the server can draw.
 * @param isLightPage used for old drawings that have no background of their own
 */
export function withDrawableDiagrams(canvasJson: unknown, isLightPage: boolean): Promise<unknown> {
  const background = isJson(canvasJson) ? canvasJson.background : undefined;
  const isLight = isHexColor(background) ? isLightBackground(background) : isLightPage;
  return convert(canvasJson, isLight ? 'default' : 'dark');
}

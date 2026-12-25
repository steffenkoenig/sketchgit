import { beforeEach, describe, expect, it, vi } from 'vitest';
import { withDrawableDiagrams } from './exportDiagrams';
import { renderMermaidToDataUrl } from './mermaidRenderer';

vi.mock('./mermaidRenderer', () => ({ renderMermaidToDataUrl: vi.fn() }));

const url = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const OLD = url('<svg width="200" height="100"><foreignObject><p>Start</p></foreignObject></svg>');
const NEW = url('<svg id="m" width="100" height="50" viewBox="0 0 100 50"><text>Start</text></svg>');

const diagram = { type: 'Image', _isMermaid: true, _mermaidCode: 'graph', src: OLD, left: 7, width: 200, height: 100, scaleX: 2 };
const rect = { type: 'Rect', width: 5 };

describe('withDrawableDiagrams', () => {
  beforeEach(() => {
    vi.mocked(renderMermaidToDataUrl).mockReset().mockResolvedValue(NEW);
  });

  it('draws an older diagram again and keeps its size on the canvas', async () => {
    const before = { background: '#ffffff', objects: [rect, diagram] };
    const after = await withDrawableDiagrams(before, false);

    expect(renderMermaidToDataUrl).toHaveBeenCalledExactlyOnceWith('graph', 'default');
    expect(after).toEqual({
      background: '#ffffff',
      objects: [rect, { ...diagram, src: NEW, width: 100, height: 50, scaleX: 4, scaleY: 2 }],
    });
    // The drawing itself is not touched.
    expect(before.objects[1]).toBe(diagram);
  });

  it('finds diagrams inside groups', async () => {
    const group = { type: 'Group', objects: [{ type: 'Group', objects: [diagram] }] };
    const after = await withDrawableDiagrams({ background: '#0a0a0f', objects: [group] }, true);
    expect(JSON.stringify(after)).not.toContain('foreignObject');
    expect(renderMermaidToDataUrl).toHaveBeenCalledWith('graph', 'dark');
  });

  it('uses the theme of the page when the drawing has no background', async () => {
    await withDrawableDiagrams({ objects: [diagram] }, true);
    expect(renderMermaidToDataUrl).toHaveBeenCalledWith('graph', 'default');
  });

  it('leaves everything else alone', async () => {
    const image = { type: 'Image', src: OLD };
    const drawing = { objects: [rect, image, { ...diagram, src: NEW }, { ...diagram, src: 'data:image/svg+xml,%' }] };
    expect(await withDrawableDiagrams(drawing, false)).toEqual(drawing);
    expect(await withDrawableDiagrams(null, false)).toBeNull();
    expect(renderMermaidToDataUrl).not.toHaveBeenCalled();
  });

  it('keeps the old picture when the diagram cannot be drawn', async () => {
    vi.mocked(renderMermaidToDataUrl).mockResolvedValue(null);
    expect(await withDrawableDiagrams({ objects: [diagram] }, false)).toEqual({ objects: [diagram] });
  });
});

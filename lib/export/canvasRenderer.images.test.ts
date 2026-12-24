/**
 * Renders with the real fabric/node (the other renderer tests mock it) and
 * looks at the pixels.
 */
import { StaticCanvas, util } from "fabric/node";
import { describe, expect, it } from "vitest";
import { renderToPNG, renderToSVG } from "./canvasRenderer";
import { CanvasNotRenderableError, MAX_RENDER_OBJECTS } from "./renderableCanvas";

const solid = (color: string) => {
  const canvas = new StaticCanvas(undefined, { width: 20, height: 20, backgroundColor: color });
  canvas.renderAll();
  return canvas.toDataURL({ format: "png", multiplier: 1 });
};
const redPng = solid("#ff0000");
const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const greenSvg = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#00ff00"/></svg>');

const image = (src: unknown, extra: object = {}) => ({
  type: "Image", left: 0, top: 0, originX: "left", originY: "top", width: 20, height: 20, src, ...extra,
});
const rect = (extra: object = {}) => ({
  type: "Rect", left: 0, top: 0, originX: "left", originY: "top", width: 20, height: 20, strokeWidth: 0, fill: "#0000ff", ...extra,
});

/** The colour at 10,10 of a small export. */
async function centrePixel(json: object): Promise<number[]> {
  const png = await renderToPNG(json, "light", 1, 40, 40);
  const canvas = new StaticCanvas(undefined, { width: 40, height: 40 });
  const element = await util.loadImage(`data:image/png;base64,${png.toString("base64")}`);
  const context = canvas.getContext();
  context.drawImage(element, 0, 0);
  return [...context.getImageData(10, 10, 1, 1).data];
}

describe("content that stays as it is", () => {
  it("draws embedded PNG and SVG images", async () => {
    expect(await centrePixel({ objects: [image(redPng)] })).toEqual([255, 0, 0, 255]);
    expect(await centrePixel({ objects: [image(greenSvg)] })).toEqual([0, 255, 0, 255]);
    expect(await renderToSVG({ objects: [image(greenSvg)] })).toContain("data:image/svg+xml");
  });

  it("draws embedded fill patterns", async () => {
    const json = { objects: [rect({ fill: { type: "pattern", source: redPng, repeat: "repeat" } })] };
    expect(await centrePixel(json)).toEqual([255, 0, 0, 255]);
  });

  it("keeps a background colour and ignores anything else in its place", async () => {
    expect(await centrePixel({ objects: [], background: "rgba(255, 0, 0, 1)" })).toEqual([255, 0, 0, 255]);
    expect(await renderToSVG({ objects: [], background: "#0a0a0f" })).toContain('fill="#0a0a0f"');
    expect(await renderToSVG({ objects: [], background: 'a "quoted" text' })).not.toContain("quoted");
    expect(await renderToSVG({ objects: [], overlay: { type: "linear", id: "custom-id" } })).not.toContain("custom-id");
  });

  it("marks the place of an image it does not load", async () => {
    expect(await centrePixel({ objects: [image("https://example.com/a.png")] })).toEqual([229, 231, 235, 255]);
  });
});

describe("limits", () => {
  it("ignores an output size in the document", async () => {
    const svg = await renderToSVG({ objects: [], width: 9000, height: 9000 });
    expect(svg).toContain('width="1920"');
  });

  it("does not decode oversized images", async () => {
    const huge = svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="20000" height="20000"><rect width="20000" height="20000" fill="red"/></svg>');
    expect(await centrePixel({ objects: [image(huge)] })).toEqual([229, 231, 235, 255]);
  });

  it("refuses too many or too deeply nested objects", async () => {
    const objects = Array.from({ length: MAX_RENDER_OBJECTS + 1 }, () => rect());
    await expect(renderToSVG({ objects })).rejects.toThrow(CanvasNotRenderableError);

    let nested: object = rect();
    for (let i = 0; i < 100; i++) nested = { type: "Group", objects: [nested] };
    await expect(renderToSVG({ objects: [nested] })).rejects.toThrow(CanvasNotRenderableError);
  });
});

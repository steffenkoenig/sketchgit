/**
 * Renders with the real fabric/node (the other renderer tests mock it) and
 * checks where the pixels come from: only from the document itself.
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { StaticCanvas, getEnv, util } from "fabric/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { renderShapeTemplateThumbnail, renderToPDF, renderToPNG, renderToSVG } from "./canvasRenderer";

let server: Server;
let dir: string;
let remote: string;
let localFile: string;
let redPng: string;
const requests: string[] = [];

const solid = (color: string) => {
  const canvas = new StaticCanvas(undefined, { width: 20, height: 20, backgroundColor: color });
  canvas.renderAll();
  return canvas.toDataURL({ format: "png", multiplier: 1 });
};
const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const image = (src: unknown, extra: object = {}) => ({
  type: "Image", left: 0, top: 0, originX: "left", originY: "top", width: 20, height: 20, src, ...extra,
});
const rect = (extra: object = {}) => ({
  type: "Rect", left: 0, top: 0, originX: "left", originY: "top", width: 20, height: 20, strokeWidth: 0, fill: "#0000ff", ...extra,
});

/**
 * SVG documents that refer to something outside themselves. The image is red,
 * and image.svg and image.css next to it paint red as well.
 */
function embeddedReferences(url: string): Array<[string, string]> {
  const [svg, css] = [url.replace(".png", ".svg"), url.replace(".png", ".css")];
  const doc = (body: string, before = "") => `${before}<svg xmlns="http://www.w3.org/2000/svg" \
xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:xi="http://www.w3.org/2001/XInclude" width="20" height="20">${body}</svg>`;
  const blue = '<rect width="20" height="20" fill="#0000ff"/>';
  const feImage = (attribute: string) =>
    `<filter id="f" x="0" y="0" width="1" height="1"><feImage ${attribute}="${url}"/></filter>` +
    '<rect width="20" height="20" filter="url(#f)"/>';
  const nested = doc(`<image width="20" height="20" href="${url}"/>`);
  return [
    ["image href", nested],
    ["image xlink:href", doc(`<image width="20" height="20" xlink:href="${url}"/>`)],
    ["use href", doc(`<use href="${svg}#red"/>`)],
    ["use xlink:href", doc(`<use xlink:href="${svg}#red"/>`)],
    ["a nested SVG", doc(`<image width="20" height="20" href="data:image/svg+xml;base64,${Buffer.from(nested).toString("base64")}"/>`)],
    ["CSS @import", doc(`<style>@import url("${css}");</style>${blue}`)],
    ["CSS url()", doc(`<style>rect{fill:url(${svg}#red);filter:url(${svg}#red);mask:url(${svg}#red)}</style>${blue}`)],
    ["feImage href", doc(feImage("href"))],
    ["feImage xlink:href", doc(feImage("xlink:href"))],
    ["xml-stylesheet", doc(blue, `<?xml-stylesheet type="text/css" href="${css}"?>`)],
    ["XInclude", doc(`<xi:include href="${svg}"/>`)],
    ["an external DTD", doc(blue, `<!DOCTYPE svg SYSTEM "${svg}">`)],
  ];
}

/** The colour at 10,10 of a small export. */
async function centrePixel(json: object): Promise<number[]> {
  const png = await renderToPNG(json, "light", 1, 40, 40);
  const canvas = new StaticCanvas(undefined, { width: 40, height: 40 });
  const element = await util.loadImage(`data:image/png;base64,${png.toString("base64")}`);
  const context = canvas.getContext();
  context.drawImage(element, 0, 0);
  return [...context.getImageData(10, 10, 1, 1).data];
}

beforeAll(async () => {
  redPng = solid("#ff0000");
  const png = Buffer.from(redPng.split(",")[1], "base64");
  server = createServer((req, res) => {
    requests.push(req.url ?? "");
    res.setHeader("Content-Type", "image/png");
    res.end(png);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  remote = `http://127.0.0.1:${(server.address() as AddressInfo).port}/image.png`;
  dir = mkdtempSync(path.join(tmpdir(), "sketchgit-export-"));
  writeFileSync(path.join(dir, "image.png"), png);
  writeFileSync(path.join(dir, "image.svg"), '<svg xmlns="http://www.w3.org/2000/svg" id="red" width="20" height="20"><rect width="20" height="20" fill="#ff0000"/></svg>');
  writeFileSync(path.join(dir, "image.css"), "rect { fill: #ff0000 !important }");
  localFile = pathToFileURL(path.join(dir, "image.png")).href;
});

afterAll(async () => {
  rmSync(dir, { recursive: true, force: true });
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => { requests.length = 0; });

describe.each([["another address", () => remote], ["a file", () => localFile]])("image sources from %s", (_name, url) => {
  const places: Array<[string, () => object]> = [
    ["an image object", () => ({ objects: [image(url())] })],
    ["an image inside groups", () => ({ objects: [{ type: "Group", objects: [{ type: "Group", objects: [image(url())] }] }] })],
    ["a fill pattern", () => ({ objects: [rect({ fill: { type: "pattern", source: url(), repeat: "repeat" } })] })],
    ["a clip path", () => ({ objects: [rect({ clipPath: image(url()) })], clipPath: image(url()) })],
    ["the background and overlay", () => ({
      objects: [],
      backgroundImage: image(url()),
      overlayImage: image(url()),
      background: { type: "pattern", source: url() },
      overlay: { type: "pattern", source: url() },
    })],
    ["an image filter", () => ({
      objects: [image(redPng, {
        filters: [
          { type: "BlendImage", image: { src: url() } },
          { type: "Composed", subFilters: [{ type: "BlendImage", image: { src: url() } }] },
        ],
      })],
    })],
    ["an unknown property", () => ({ objects: [rect({ custom: image(url()) })] })],
    ["a list instead of a string", () => ({ objects: [image([url()])] })],
    ["an image within an SVG image", () => ({
      objects: [image(svgUrl(
        `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><image width="20" height="20" href="${url()}"/></svg>`,
      ))],
    })],
  ];

  it.each(places)("are not loaded for %s", async (place, build) => {
    const json = build();
    const [svg, pixel] = [await renderToSVG(json), await centrePixel(json)];
    await renderShapeTemplateThumbnail(json);

    expect(requests).toEqual([]);
    if (place !== "an image filter") expect(pixel).not.toEqual([255, 0, 0, 255]);
    expect(svg).not.toContain(place === "an image within an SVG image" ? "\"" + url() : url());
  });

  it("are not loaded for a PDF", async () => {
    await renderToPDF({ objects: [image(url()), ...embeddedReferences(url()).map(([, svg]) => image(svgUrl(svg)))] });
    expect(requests).toEqual([]);
  }, 30_000); // rendering all of them takes seconds on a busy machine

  it.each(embeddedReferences("").map(([name]) => name))("are not loaded by an embedded SVG through %s", async (name) => {
    const [, svg] = embeddedReferences(url()).find(([other]) => other === name)!;
    const json = { objects: [image(svgUrl(svg))] };
    const pixel = await centrePixel(json);
    await renderShapeTemplateThumbnail(json);
    expect(requests).toEqual([]);
    expect(pixel).not.toEqual([255, 0, 0, 255]);
  });

  it("are refused by the resource loader itself", async () => {
    const element = getEnv().document.createElement("img");
    const outcome = new Promise((resolve) => {
      element.onload = () => resolve("loaded");
      element.onerror = () => resolve("refused");
    });
    element.src = url();
    expect(await outcome).toBe("refused");
    expect(requests).toEqual([]);
  });
});

describe("SVG export", () => {
  it.each(['"><script>1</script>', '" onload="1'])("contains no active content from %j", async (text) => {
    const box = rect({ id: text, stroke: text, strokeDashArray: [text], strokeLineCap: text });
    const label = { type: "IText", text, fontFamily: text, fill: text, styles: { 0: { 0: { fill: text } } } };
    const gradient = { type: "linear", id: text, coords: { x1: 0, y1: 0, x2: 9, y2: 0 }, colorStops: [{ offset: 0, color: text }] };
    const svg = await renderToSVG({
      version: text, background: text, overlay: gradient, objects: [box, label, rect({ fill: gradient })],
    });
    const { DOMParser } = getEnv().window as Window & typeof globalThis;
    const document = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(document.querySelectorAll("script, [onload]")).toHaveLength(0);
    expect(document.querySelectorAll("rect").length).toBeGreaterThan(0);
  });
});

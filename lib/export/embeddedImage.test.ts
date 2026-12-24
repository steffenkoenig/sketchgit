import { describe, expect, it } from "vitest";
import { inspectImageBytes, inspectImageUrl, isEmbeddedImageUrl, MAX_IMAGE_SIDE } from "./embeddedImage";

const svg = (attributes: string, before = "") =>
  Buffer.from(`${before}<svg xmlns="http://www.w3.org/2000/svg" ${attributes}></svg>`);

function png(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(24);
  bytes.writeUInt32BE(0x89504e47, 0);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

describe("isEmbeddedImageUrl", () => {
  it("accepts the image types the editor and the renderer know", () => {
    expect(isEmbeddedImageUrl("data:image/png;base64,AAAA")).toBe(true);
    expect(isEmbeddedImageUrl("data:image/svg+xml;charset=utf-8,%3Csvg%3E")).toBe(true);
  });

  it.each([undefined, null, 1, "", ["data:image/png;base64,AAAA"], "/logo.png", "https://example.com/a.png",
    "data:text/html,hi", " data:image/png;base64,AAAA"])("rejects %j", (value) => {
    expect(isEmbeddedImageUrl(value)).toBe(false);
  });
});

describe("inspectImageBytes", () => {
  it("reads the size of PNG, GIF and JPEG images", () => {
    expect(inspectImageBytes(png(40, 30))).toEqual({ width: 40, height: 30 });
    expect(inspectImageBytes(Buffer.from([...Buffer.from("GIF89a"), 40, 0, 30, 0]))).toEqual({ width: 40, height: 30 });
    const jpeg = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xff, 0xc0, 0, 11, 8, 0, 30, 0, 40, 1, 1, 0x11, 0];
    expect(inspectImageBytes(Buffer.from(jpeg))).toEqual({ width: 40, height: 30 });
  });

  it("reads the size of SVG images", () => {
    expect(inspectImageBytes(svg('width="40" height="30px"'))).toEqual({ width: 40, height: 30 });
    expect(inspectImageBytes(svg("width='1in' height='1e2'"))).toEqual({ width: 96, height: 100 });
    expect(inspectImageBytes(svg('width="40" height="30"', '<?xml version="1.0"?><!-- <svg> -->\n<!DOCTYPE svg>')))
      .toEqual({ width: 40, height: 30 });
  });

  it("goes by the real attributes, not by text that looks like them", () => {
    expect(inspectImageBytes(svg(`data-a=" width='5' height='5'" width="99999" height="10"`))).toBeNull();
    expect(inspectImageBytes(svg('width="99999" height="10"', '<!-- <svg width="5" height="5"> -->'))).toBeNull();
  });

  it.each([
    ["a side is too long", png(MAX_IMAGE_SIDE + 1, 1)],
    ["the area is too large", png(10_000, 10_000)],
    ["the size is zero", png(0, 10)],
    ["the file is truncated", png(10, 10).subarray(0, 10)],
    ["an SVG has no absolute size", svg('width="100%" height="10"')],
    ["an SVG size depends on a font", svg('width="10em" height="10em"')],
    ["an SVG declares entities", svg('width="4" height="3"', '<!DOCTYPE svg [<!ENTITY a "b">]>')],
    ["the format is unknown", Buffer.from("BM not supported")],
    ["there is no content", Buffer.alloc(0)],
  ])("returns null when %s", (_reason, bytes) => {
    expect(inspectImageBytes(bytes)).toBeNull();
  });
});

describe("inspectImageUrl", () => {
  it("decodes both encodings of a data URL", () => {
    const image = svg('width="40" height="30"');
    expect(inspectImageUrl(`data:image/svg+xml;base64,${image.toString("base64")}`)).toEqual({ width: 40, height: 30 });
    expect(inspectImageUrl(`data:image/svg+xml,${encodeURIComponent(image.toString())}`)).toEqual({ width: 40, height: 30 });
  });

  it("returns null for a body that cannot be decoded", () => {
    expect(inspectImageUrl("data:image/svg+xml,%E0%A4%A")).toBeNull();
  });
});

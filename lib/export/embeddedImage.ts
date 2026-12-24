/**
 * embeddedImage – which images the server-side renderer may load.
 *
 * Exports and thumbnails only ever use images that are embedded in the canvas
 * JSON as a `data:` URL. The editor itself creates nothing else: Mermaid
 * diagrams are SVG data URLs and fill patterns are PNG data URLs.
 *
 * Pure functions, no I/O and no fabric import.
 */

/** Longest accepted data URL, in characters. */
export const MAX_IMAGE_URL_LENGTH = 2 * 1024 * 1024;
/** Longest accepted side and largest accepted area of one image, in pixels. */
export const MAX_IMAGE_SIDE = 16_384;
export const MAX_IMAGE_PIXELS = 32_000_000;

export interface ImageSize {
  width: number;
  height: number;
}

const DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|gif|svg\+xml)(?:;[^,]{0,200})?,/i;

/** True when `value` is a string holding an embedded image of a supported type. */
export function isEmbeddedImageUrl(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_IMAGE_URL_LENGTH && DATA_IMAGE_RE.test(value);
}

function decodeDataUrl(url: string): Buffer | null {
  const comma = url.indexOf(",");
  const isBase64 = /;\s*base64\s*$/i.test(url.slice(0, comma));
  const body = url.slice(comma + 1);
  try {
    const text = decodeURIComponent(body);
    return Buffer.from(text, isBase64 ? "base64" : "utf8");
  } catch {
    return null;
  }
}

// ─── Reading the size without decoding the pixels ─────────────────────────────

function pngSize(b: Buffer): ImageSize | null {
  return b.length >= 24 ? { width: b.readUInt32BE(16), height: b.readUInt32BE(20) } : null;
}

function gifSize(b: Buffer): ImageSize | null {
  return b.length >= 10 ? { width: b.readUInt16LE(6), height: b.readUInt16LE(8) } : null;
}

function jpegSize(b: Buffer): ImageSize | null {
  let pos = 2;
  while (pos + 9 <= b.length) {
    if (b[pos] !== 0xff) return null;
    const marker = b[pos + 1];
    if (marker === 0xff) {
      pos += 1; // fill byte
      continue;
    }
    const isFrameHeader =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrameHeader) return { height: b.readUInt16BE(pos + 5), width: b.readUInt16BE(pos + 7) };
    const segmentLength = b.readUInt16BE(pos + 2);
    if (segmentLength < 2) return null;
    pos += 2 + segmentLength;
  }
  return null;
}

/** Absolute units only: a size relative to a font or viewport cannot be known here. */
const PX_PER_UNIT: Record<string, number> = {
  "": 1, px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4,
};

function svgLength(raw: string | undefined): number | null {
  const parts = /^\s*(\+?[\d.]+(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(raw ?? "");
  const factor = parts ? PX_PER_UNIT[parts[2].toLowerCase()] : undefined;
  return parts && factor !== undefined ? Number(parts[1]) * factor : null;
}

/** The opening tag of the root element, or null when this is not a plain SVG document. */
function svgRootTag(text: string): string | null {
  if (/<!ENTITY/i.test(text)) return null;
  let rest = text.replace(/^\uFEFF/, "").trimStart();
  // Skip the XML declaration, comments and the doctype in front of the root element.
  for (;;) {
    let end: string;
    if (rest.startsWith("<?")) end = "?>";
    else if (rest.startsWith("<!--")) end = "-->";
    else if (rest.startsWith("<!")) end = ">";
    else break;
    const at = rest.indexOf(end);
    if (at === -1) return null;
    rest = rest.slice(at + end.length).trimStart();
  }
  return /^<svg(?=[\s>/])(?:[^>"']|"[^"]*"|'[^']*')*>/.exec(rest)?.[0] ?? null;
}

function svgSize(b: Buffer): ImageSize | null {
  const tag = svgRootTag(b.toString("utf8"));
  if (!tag) return null;
  const attributes = new Map<string, string>();
  for (const [, name, doubleQuoted, singleQuoted] of tag.matchAll(/\s([^\s=>"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attributes.set(name, doubleQuoted ?? singleQuoted);
  }
  // The decoder needs both sides as well; it has no fallback to the view box.
  const width = svgLength(attributes.get("width"));
  const height = svgLength(attributes.get("height"));
  return width === null || height === null ? null : { width, height };
}

/**
 * Reads the pixel size from the image header. Goes by the content, not by the
 * declared type, because that is what the decoder does as well. Returns null
 * for anything the renderer cannot decode or that exceeds the limits.
 */
export function inspectImageBytes(bytes: Buffer): ImageSize | null {
  let size: ImageSize | null;
  if (bytes.length >= 4 && bytes.readUInt32BE(0) === 0x89504e47) size = pngSize(bytes);
  else if (bytes.toString("latin1", 0, 3) === "GIF") size = gifSize(bytes);
  else if (bytes.length >= 2 && bytes.readUInt16BE(0) === 0xffd8) size = jpegSize(bytes);
  else size = svgSize(bytes);

  if (!size) return null;
  const { width, height } = size;
  const isWithinLimits =
    width > 0 && height > 0 && width <= MAX_IMAGE_SIDE && height <= MAX_IMAGE_SIDE && width * height <= MAX_IMAGE_PIXELS;
  return isWithinLimits ? size : null;
}

/** Size of an embedded image, or null when the renderer must not load it. */
export function inspectImageUrl(value: unknown): ImageSize | null {
  if (!isEmbeddedImageUrl(value)) return null;
  const bytes = decodeDataUrl(value);
  return bytes && inspectImageBytes(bytes);
}

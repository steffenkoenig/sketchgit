/**
 * renderableCanvas – turns untrusted canvas JSON into what the headless
 * renderer accepts.
 *
 * Fabric revives every nested value that carries a known `type`, whatever key
 * it sits under, so this walks the whole tree instead of a list of known
 * places. The input is never modified.
 *
 *  - Images that are not embedded in the document are drawn as a neutral
 *    placeholder of the same size and position (see embeddedImage.ts).
 *  - Only the parts of the canvas that describe its content are kept; the
 *    output size is the renderer's decision, not the document's.
 *  - Effects the editor cannot create, but which are very expensive to render,
 *    are left out.
 */
import { inspectImageUrl, MAX_IMAGE_URL_LENGTH } from "./embeddedImage";

/** Largest canvas JSON accepted for an export, in characters. Same as for commits. */
export const MAX_EXPORT_JSON_LENGTH = MAX_IMAGE_URL_LENGTH;
export const MAX_RENDER_OBJECTS = 5_000;
const MAX_DEPTH = 64;
/** All images of one document together, in pixels. */
const MAX_TOTAL_IMAGE_PIXELS = 64_000_000;

export class CanvasNotRenderableError extends Error {}

const CANVAS_KEYS = ["version", "objects", "backgroundImage", "overlayImage"] as const;
/** Plain colours, the only kind of background the editor sets. */
const COLOR_KEYS = ["background", "overlay"] as const;
const COLOR_RE = /^[\w#(),.%\s/+-]{1,100}$/;

const SKIPPED_KEYS = new Set(["__proto__", "clipPath", "filters", "resizeFilter", "shadow"]);
const IMAGE_URL_KEYS = new Set(["src", "source"]);

const PLACEHOLDER_KEYS = [
  "left", "top", "width", "height", "scaleX", "scaleY", "angle", "skewX", "skewY",
  "flipX", "flipY", "originX", "originY", "opacity", "visible", "_id",
] as const;

type Json = Record<string, unknown>;

interface Budget {
  objects: number;
  imagePixels: number;
}

function mayLoadImage(url: unknown, budget: Budget): boolean {
  const size = inspectImageUrl(url);
  if (!size) return false;
  budget.imagePixels += size.width * size.height;
  return budget.imagePixels <= MAX_TOTAL_IMAGE_PIXELS;
}

function isImage(node: Json): boolean {
  return typeof node.type === "string" && node.type.toLowerCase() === "image";
}

function placeholderFor(image: Json): Json {
  const box: Json = {
    type: "Rect",
    fill: "#e5e7eb",
    stroke: "#9ca3af",
    strokeWidth: 1,
    strokeDashArray: [6, 4],
    strokeUniform: true,
  };
  for (const key of PLACEHOLDER_KEYS) {
    if (typeof image[key] !== "object" && image[key] !== undefined) box[key] = image[key];
  }
  return box;
}

function cleanObject(node: Json, depth: number, budget: Budget): Json {
  if (typeof node.type === "string") {
    budget.objects += 1;
    if (budget.objects > MAX_RENDER_OBJECTS) {
      throw new CanvasNotRenderableError("The canvas has too many objects to export.");
    }
  }
  const hasImageUrl = isImage(node) && mayLoadImage(node.src, budget);
  if (isImage(node) && !hasImageUrl) return placeholderFor(node);

  const clean: Json = {};
  for (const [key, value] of Object.entries(node)) {
    if (SKIPPED_KEYS.has(key)) continue;
    if (IMAGE_URL_KEYS.has(key)) {
      if (hasImageUrl ? key === "src" : mayLoadImage(value, budget)) clean[key] = value;
      continue;
    }
    clean[key] = cleanValue(value, depth + 1, budget);
  }
  return clean;
}

function cleanValue(value: unknown, depth: number, budget: Budget): unknown {
  if (value === null || typeof value !== "object") return value;
  if (depth > MAX_DEPTH) throw new CanvasNotRenderableError("The canvas is nested too deeply to export.");
  if (Array.isArray(value)) return value.map((item) => cleanValue(item, depth + 1, budget));
  return cleanObject(value as Json, depth, budget);
}

/**
 * Returns a copy of `json` that is safe to hand to Fabric on the server.
 * @throws {CanvasNotRenderableError} when the document exceeds the limits.
 */
export function toRenderableCanvas(json: object): Json {
  const budget: Budget = { objects: 0, imagePixels: 0 };
  const clean: Json = {};
  for (const key of CANVAS_KEYS) {
    const value = (json as Json)[key];
    if (value !== undefined) clean[key] = cleanValue(value, 1, budget);
  }
  for (const key of COLOR_KEYS) {
    const value = (json as Json)[key];
    if (typeof value === "string" && COLOR_RE.test(value)) clean[key] = value;
  }
  return clean;
}

/**
 * drawingFile – a drawing saved as a file, and read again. A file is untrusted input: only known
 * kinds of objects and properties get through, and pictures only when they are part of the file.
 * Pure: no DOM, no Fabric.
 */
import { z } from 'zod';

type Json = Record<string, unknown>;

export const FILE_TYPE = 'sketchgit-drawing';
export const FILE_VERSION = 1;
/** An Excalidraw file holds its pictures as they came from the camera, so it can be large. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILE_OBJECTS = 2_000;
export const MAX_TEXT_LENGTH = 10_000;
export const MAX_COORDINATE = 1_000_000;
const MAX_POINTS = 20_000;
const MAX_DATA_URL = 8 * 1024 * 1024;

export type DrawingFileProblem = 'broken' | 'newer' | 'tooBig' | 'tooMany' | 'empty' | 'full';

export class DrawingFileError extends Error {
  constructor(public readonly problem: DrawingFileProblem) {
    super(problem);
  }
}

export interface DrawingContent {
  objects: Json[];
  /** How many elements of the file cannot be shown here */
  skipped: number;
}

export const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

export const RASTER_DATA_URL = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

const coordinate = z.number().min(-MAX_COORDINATE).max(MAX_COORDINATE);
const size = z.number().min(0).max(MAX_COORDINATE);
const color = z.string().regex(/^(#[0-9a-f]{3,8}|[a-z]{0,30}|(rgb|hsl)a?\([\d\s.,%/-]{1,60}\))$/i);
const raster = z.string().max(MAX_DATA_URL).regex(RASTER_DATA_URL);
const pattern = z.object({ type: z.string().regex(/^pattern$/i), source: raster, repeat: z.enum(['repeat', 'repeat-x', 'repeat-y', 'no-repeat']) });
const paint = z.union([color, pattern]).nullable();
const id = z.string().regex(/^[\w-]{1,64}$/);
const arrowHead = z.enum(['none', 'open', 'triangle', 'triangle-outline']);
const isSafeLink = (link: string) => /^(https?:\/\/|mailto:)/i.test(link);

/** The description of a hand-drawn shape: a short flat object, stored as JSON text. */
const geometry = z.string().max(2_000).refine((text) => {
  try {
    const value: unknown = JSON.parse(text);
    return isJson(value) && Object.values(value).every((v) =>
      typeof v === 'boolean' || (typeof v === 'string' && v.length <= 30) || coordinate.safeParse(v).success);
  } catch {
    return false;
  }
});

const TYPES = ['rect', 'ellipse', 'circle', 'triangle', 'line', 'path', 'polyline', 'polygon', 'itext', 'i-text', 'textbox', 'text', 'image', 'group'];
const objectSchema = z.object({
  type: z.string().refine((type) => TYPES.includes(type.toLowerCase())),
  originX: z.enum(['left', 'center', 'right']), originY: z.enum(['top', 'center', 'bottom']),
  left: coordinate, top: coordinate, width: size, height: size,
  scaleX: z.number().min(-1000).max(1000), scaleY: z.number().min(-1000).max(1000),
  angle: z.number().min(-36_000).max(36_000), skewX: z.number().min(-89).max(89), skewY: z.number().min(-89).max(89),
  flipX: z.boolean(), flipY: z.boolean(), visible: z.boolean(), opacity: z.number().min(0).max(1),
  fill: paint, stroke: paint, backgroundColor: color,
  strokeWidth: z.number().min(0).max(1_000), strokeDashArray: z.array(size).max(20).nullable(), strokeDashOffset: coordinate,
  strokeLineCap: z.enum(['butt', 'round', 'square']), strokeLineJoin: z.enum(['miter', 'round', 'bevel']),
  strokeMiterLimit: size, strokeUniform: z.boolean(), fillRule: z.enum(['nonzero', 'evenodd']), paintFirst: z.enum(['fill', 'stroke']),
  rx: size, ry: size, radius: size, startAngle: coordinate, endAngle: coordinate, counterClockwise: z.boolean(),
  x1: coordinate, y1: coordinate, x2: coordinate, y2: coordinate,
  points: z.array(z.object({ x: coordinate, y: coordinate })).max(MAX_POINTS),
  path: z.array(z.tuple([z.string().regex(/^[MLHVCSQTAZ]$/i)], coordinate)).max(MAX_POINTS),
  text: z.string().max(MAX_TEXT_LENGTH),
  fontSize: z.number().min(1).max(1_000), fontFamily: z.string().regex(/^[\w ,'"-]{0,100}$/),
  fontWeight: z.union([z.number(), z.enum(['normal', 'bold'])]), fontStyle: z.enum(['', 'normal', 'italic', 'oblique']),
  textAlign: z.string().regex(/^[a-z-]{0,20}$/), textBackgroundColor: color, lineHeight: z.number().min(0).max(10),
  charSpacing: coordinate, underline: z.boolean(), overline: z.boolean(), linethrough: z.boolean(), minWidth: size,
  splitByGrapheme: z.boolean(),
  src: raster, cropX: size, cropY: size,
  _id: id, _isArrow: z.boolean(), _link: z.string().max(2_000).refine(isSafeLink),
  _fillPattern: z.enum(['filled', 'striped', 'crossed']), _fillColor: color,
  _arrowHeadStart: arrowHead, _arrowHeadEnd: arrowHead, _arrowType: z.enum(['sharp', 'curved', 'elbow']),
  _sloppiness: z.enum(['architect', 'artist', 'cartoonist', 'doodle']), _origGeom: geometry,
  _attachedFrom: id, _attachedTo: id,
  _attachedFromAnchorX: coordinate, _attachedFromAnchorY: coordinate, _attachedToAnchorX: coordinate, _attachedToAnchorY: coordinate,
  _x1: coordinate, _y1: coordinate, _x2: coordinate, _y2: coordinate, _gcx: coordinate, _gcy: coordinate,
  _isMermaid: z.boolean(), _mermaidCode: z.string().max(MAX_TEXT_LENGTH),
}).partial().required({ type: true });

const NEEDS: Record<string, string> = {
  path: 'path', polyline: 'points', polygon: 'points', image: 'src', group: 'objects',
  itext: 'text', 'i-text': 'text', textbox: 'text', text: 'text',
};

/** A diagram is drawn again from its code, so the code must not ask for anything from elsewhere. */
const isLocalDiagram = (code: string) => !/url\(|@import|themeCSS|<\s*(img|image)|\bimg\s*:/i.test(code);

interface Count { objects: number }

/** The object with only known properties, or a DrawingFileError. */
function checkObject(value: unknown, count: Count, depth: number): Json {
  if (!isJson(value) || depth > 5) throw new DrawingFileError('broken');
  count.objects += 1;
  if (count.objects > MAX_FILE_OBJECTS) throw new DrawingFileError('tooMany');
  const isDiagram = value._isMermaid === true && typeof value._mermaidCode === 'string';
  // The picture of a diagram is an SVG; it is left out and drawn again when the file is inserted.
  const parsed = objectSchema.safeParse(isDiagram ? { ...value, src: undefined } : value);
  if (!parsed.success) throw new DrawingFileError('broken');
  const object = parsed.data as Json;
  if (object.src === undefined) delete object.src;
  const type = String(object.type).toLowerCase();
  if (type === 'group') {
    if (!Array.isArray(value.objects)) throw new DrawingFileError('broken');
    object.objects = value.objects.map((child) => checkObject(child, count, depth + 1));
  }
  const needed = NEEDS[type];
  if (needed && !isDiagram && object[needed] === undefined) throw new DrawingFileError('broken');
  if (isDiagram && !isLocalDiagram(String(object._mermaidCode))) throw new DrawingFileError('broken');
  return object;
}

export function checkObjects(values: unknown[]): Json[] {
  const count: Count = { objects: 0 };
  return values.map((value) => checkObject(value, count, 0));
}

/** Leave out what the file must not hold, instead of refusing the whole drawing. */
function forSaving(value: unknown): unknown {
  if (!isJson(value)) return value;
  const object = { ...value };
  if (typeof object._link === 'string' && !isSafeLink(object._link)) delete object._link;
  if (object._isMermaid) delete object.src;
  // Fabric writes these even when they are not used.
  for (const key of ['shadow', 'clipPath']) delete object[key];
  if (Array.isArray(object.objects)) object.objects = object.objects.map(forSaving);
  return object;
}

/** The text of the file for a drawing as the canvas serialises it. Objects only: no names, no comments. */
export function writeDrawingFile(canvasData: string): string {
  const data = JSON.parse(canvasData) as { objects?: unknown[] };
  const objects = checkObjects((data.objects ?? []).map(forSaving));
  if (objects.length === 0) throw new DrawingFileError('empty');
  const text = JSON.stringify({ type: FILE_TYPE, version: FILE_VERSION, objects });
  if (text.length > MAX_FILE_BYTES) throw new DrawingFileError('tooBig');
  return text;
}

/** The content of a file of our own kind. */
export function readDrawing(content: Json): DrawingContent {
  if (typeof content.version === 'number' && content.version > FILE_VERSION) throw new DrawingFileError('newer');
  if (content.version !== FILE_VERSION || !Array.isArray(content.objects)) throw new DrawingFileError('broken');
  return { objects: checkObjects(content.objects), skipped: 0 };
}

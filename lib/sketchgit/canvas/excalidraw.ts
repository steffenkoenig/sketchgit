/**
 * excalidraw – turns the simple elements of an Excalidraw file into objects of this canvas.
 * Pure: no DOM, no Fabric. The result is checked like any other file (drawingFile.ts).
 */
import { DrawingFileError, isJson, MAX_FILE_OBJECTS, RASTER_DATA_URL, type DrawingContent } from './drawingFile';

type Json = Record<string, unknown>;
interface XY { x: number; y: number }

export const EXCALIDRAW_VERSION = 2;
const ROUNDED = 12;
const HEAD_LENGTH = 14;
const HEAD_SPREAD = 0.4;
const LINE_HEIGHT = 1.25;

const num = (value: unknown, otherwise = 0): number => (typeof value === 'number' && Number.isFinite(value) ? value : otherwise);
const str = (value: unknown, otherwise: string): string => (typeof value === 'string' && value ? value : otherwise);
const radians = (element: Json) => num(element.angle);

function styleOf(element: Json): Json {
  const strokeWidth = num(element.strokeWidth, 1);
  const dashes: Record<string, number[]> = { dashed: [strokeWidth * 4, strokeWidth * 3], dotted: [strokeWidth, strokeWidth * 2] };
  const link = str(element.link, '');
  return {
    originX: 'center', originY: 'center',
    stroke: str(element.strokeColor, '#1e1e1e'), strokeWidth, strokeUniform: true,
    strokeDashArray: dashes[String(element.strokeStyle)] ?? null,
    opacity: Math.min(1, Math.max(0, num(element.opacity, 100) / 100)),
    ...(/^(https?:\/\/|mailto:)/i.test(link) ? { _link: link } : {}),
  };
}

const fillOf = (element: Json) => str(element.backgroundColor, 'transparent');

/** Position, size and turn of an element that fills a box. */
function boxOf(element: Json): Json {
  const width = Math.abs(num(element.width));
  const height = Math.abs(num(element.height));
  return {
    left: num(element.x) + num(element.width) / 2, top: num(element.y) + num(element.height) / 2,
    width, height, angle: (radians(element) * 180) / Math.PI,
  };
}

/** The points of a line element on the canvas, with its turn applied. */
function pointsOf(element: Json): XY[] {
  const raw = Array.isArray(element.points) ? element.points : [];
  const points = raw.map((p) => (Array.isArray(p) ? { x: num(element.x) + num(p[0]), y: num(element.y) + num(p[1]) } : null));
  if (points.length === 0 || points.some((p) => p === null)) return [];
  const found = points as XY[];
  const { cx, cy } = centerOf(found);
  const cos = Math.cos(radians(element));
  const sin = Math.sin(radians(element));
  return found.map(({ x, y }) => ({ x: cx + (x - cx) * cos - (y - cy) * sin, y: cy + (x - cx) * sin + (y - cy) * cos }));
}

function centerOf(points: XY[]): { cx: number; cy: number; width: number; height: number } {
  // Not Math.min(...xs): a freehand line can have more points than a call takes arguments.
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
  }
  return { cx: (left + right) / 2, cy: (top + bottom) / 2, width: right - left, height: bottom - top };
}

/** A path, or a polygon, through the given points. Inside a group `origin` is the middle of the group. */
function shapeThrough(type: 'Path' | 'Polyline' | 'Polygon', points: XY[], origin: XY): Json {
  const { cx, cy, width, height } = centerOf(points);
  const geometry = type === 'Path'
    ? { path: points.map(({ x, y }, i) => [i === 0 ? 'M' : 'L', x, y]) }
    : { points };
  return { type, originX: 'center', originY: 'center', left: cx - origin.x, top: cy - origin.y, width, height, ...geometry };
}

function lineThrough(start: XY, end: XY, origin: XY): Json {
  const { cx, cy, width, height } = centerOf([start, end]);
  return {
    type: 'Line', left: cx - origin.x, top: cy - origin.y, width, height,
    x1: start.x - cx, y1: start.y - cy, x2: end.x - cx, y2: end.y - cy,
  };
}

const NOWHERE = { x: 0, y: 0 };

function headAt(tip: XY, from: XY, style: Json, origin: XY): Json {
  const angle = Math.atan2(tip.y - from.y, tip.x - from.x);
  const back = (turn: number) => ({
    x: tip.x - HEAD_LENGTH * Math.cos(angle + turn), y: tip.y - HEAD_LENGTH * Math.sin(angle + turn),
  });
  return {
    ...style, ...shapeThrough('Polygon', [tip, back(-HEAD_SPREAD), back(HEAD_SPREAD)], origin),
    fill: style.stroke, strokeWidth: 1, strokeDashArray: null,
  };
}

/** Where an arrow holds on to a shape, as the canvas remembers it. */
function attachment(end: 'From' | 'To', binding: unknown, point: XY, shapes: Map<string, Json>): Json {
  if (!isJson(binding)) return {};
  const shape = shapes.get(String(binding.elementId));
  if (!shape) return {};
  const box = boxOf(shape);
  return {
    [`_attached${end}`]: shape.id,
    [`_attached${end}AnchorX`]: point.x - num(box.left),
    [`_attached${end}AnchorY`]: point.y - num(box.top),
  };
}

function arrow(element: Json, points: XY[], shapes: Map<string, Json>): Json {
  const style = styleOf(element);
  const start = points[0];
  const end = points[points.length - 1];
  const { cx, cy, width, height } = centerOf(points);
  const origin = { x: cx, y: cy };
  const body = points.length === 2 ? lineThrough(start, end, origin) : shapeThrough('Path', points, origin);
  const children = [{ ...style, ...body, fill: 'transparent', _link: undefined }];
  const heads = { start: element.startArrowhead ? 'triangle' : 'none', end: element.endArrowhead === null ? 'none' : 'triangle' };
  if (heads.end !== 'none') children.push(headAt(end, points[points.length - 2], style, origin) as never);
  if (heads.start !== 'none') children.push(headAt(start, points[1], style, origin) as never);
  return {
    type: 'Group', originX: 'center', originY: 'center', left: cx, top: cy, width, height, objects: children,
    ...(style._link ? { _link: style._link } : {}),
    _isArrow: true, _arrowHeadStart: heads.start, _arrowHeadEnd: heads.end, _arrowType: 'sharp',
    _x1: start.x, _y1: start.y, _x2: end.x, _y2: end.y,
    ...attachment('From', element.startBinding, start, shapes),
    ...attachment('To', element.endBinding, end, shapes),
  };
}

function linear(element: Json, shapes: Map<string, Json>): Json | null {
  const points = pointsOf(element);
  if (points.length < 2) return null;
  if (element.type === 'arrow') return arrow(element, points, shapes);
  const body = element.type === 'line' && points.length === 2
    ? lineThrough(points[0], points[1], NOWHERE)
    : shapeThrough('Path', points, NOWHERE);
  return { ...styleOf(element), ...body, fill: element.type === 'line' ? fillOf(element) : 'transparent' };
}

function diamond(element: Json): Json {
  const { left, top, width, height, angle } = boxOf(element) as Record<string, number>;
  const points = [
    { x: left, y: top - height / 2 }, { x: left + width / 2, y: top },
    { x: left, y: top + height / 2 }, { x: left - width / 2, y: top },
  ];
  return { ...styleOf(element), ...shapeThrough('Polygon', points, NOWHERE), angle, fill: fillOf(element) };
}

function text(element: Json): Json | null {
  if (typeof element.text !== 'string' || !element.text) return null;
  const { stroke, opacity, _link } = styleOf(element) as Record<string, unknown>;
  return {
    type: 'IText', originX: 'center', originY: 'center', ...boxOf(element), text: element.text,
    fontSize: num(element.fontSize, 20), fontFamily: 'Fira Code', lineHeight: LINE_HEIGHT / 1.13,
    fill: stroke, opacity, ...(_link ? { _link } : {}),
  };
}

/** Width and height are the size in the drawing; the picture is made smaller and scaled into it later. */
function image(element: Json, files: Json): Json | null {
  const file = files[String(element.fileId)];
  const src = isJson(file) ? file.dataURL : undefined;
  if (typeof src !== 'string' || !RASTER_DATA_URL.test(src)) return null;
  const { left, top, angle, width, height } = boxOf(element);
  return { type: 'Image', originX: 'center', originY: 'center', left, top, angle, width, height, src };
}

function convert(element: Json, shapes: Map<string, Json>, files: Json): Json | null {
  const shape = () => ({ ...styleOf(element), ...boxOf(element), fill: fillOf(element) });
  switch (element.type) {
    case 'rectangle': {
      const radius = element.roundness ? ROUNDED : 0;
      return { type: 'Rect', ...shape(), rx: radius, ry: radius };
    }
    case 'ellipse': {
      const box = shape() as Json;
      return { type: 'Ellipse', ...box, rx: num(box.width) / 2, ry: num(box.height) / 2 };
    }
    case 'diamond': return diamond(element);
    case 'line':
    case 'arrow':
    case 'freedraw': return linear(element, shapes);
    case 'text': return text(element);
    case 'image': return image(element, files);
    default: return null;
  }
}

/** Objects for the elements of a parsed .excalidraw file, not yet checked. */
export function readExcalidraw(content: Json): DrawingContent {
  if (typeof content.version === 'number' && content.version > EXCALIDRAW_VERSION) throw new DrawingFileError('newer');
  if (!Array.isArray(content.elements)) throw new DrawingFileError('broken');
  const elements = content.elements.filter((e): e is Json => isJson(e) && !e.isDeleted);
  if (elements.length > MAX_FILE_OBJECTS) throw new DrawingFileError('tooMany');
  const files = isJson(content.files) ? content.files : {};
  const shapes = new Map(elements
    .filter((e) => ['rectangle', 'ellipse', 'diamond', 'text', 'image'].includes(String(e.type)))
    .map((e) => [String(e.id), e]));
  const objects: Json[] = [];
  let skipped = 0;
  for (const element of elements) {
    const object = convert(element, shapes, files);
    // The id is kept so that arrows find their shapes; the canvas gives new ones when it inserts.
    if (object) objects.push({ ...object, _id: element.id });
    else skipped += 1;
  }
  return { objects, skipped };
}

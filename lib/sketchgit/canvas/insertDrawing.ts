/**
 * insertDrawing – adds the content of a drawing file to the drawing, and saves the drawing as a file.
 * Inserting goes the same way as pasting: new ids, connections kept, selected, one step to undo.
 */
import { util, type FabricObject } from 'fabric';
import { logger } from '../logger';
import { isViewer } from './clipboardEvents';
import type { Box, Point } from './copies';
import { DrawingFileError, MAX_FILE_BYTES, writeDrawingFile, type DrawingFileProblem } from './drawingFile';
import { parseDrawingFile } from './fileContent';
import { MAX_DRAWING_LENGTH, shrinkImage } from './images';
import { isHexColor, isLightBackground } from './canvasBackground';
import { renderMermaidToDataUrl } from './mermaidRenderer';

type Json = Record<string, unknown>;

/** A message for the user; the toolbar translates it. */
export const DRAWING_FILE_EVENT = 'sketchgit:drawingFile';
export interface DrawingFileMessage {
  key: DrawingFileProblem | 'inserted' | 'insertedSkipped' | 'saved';
  isError: boolean;
  count?: number;
}

export interface DrawingCanvas {
  getCanvasData(): string;
  getView(): Box;
  addCopies(objects: Json[], by: Point): Promise<void>;
  zoomToFit(): void;
}

const say = (key: DrawingFileMessage['key'], isError = false, count?: number) =>
  document.dispatchEvent(new CustomEvent<DrawingFileMessage>(DRAWING_FILE_EVENT, { detail: { key, isError, count } }));

export const isDrawingFile = (file: File): boolean => /\.(json|excalidraw)$/i.test(file.name);

export function saveDrawingFile(canvasData: string, name: string): void {
  try {
    const url = URL.createObjectURL(new Blob([writeDrawingFile(canvasData)], { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `${name}.sketchgit.json` });
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    say('saved');
  } catch (err: unknown) {
    logger.warn({ err }, 'saveDrawingFile: could not save');
    say(err instanceof DrawingFileError ? err.problem : 'broken', true);
  }
}

function toBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',');
  const bytes = Uint8Array.from(atob(dataUrl.slice(comma + 1)), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: dataUrl.slice('data:'.length, dataUrl.indexOf(';')) });
}

/** A picture of an Excalidraw file is as large as the original: make it fit, at the size it had. */
async function shrunk(object: Json): Promise<Json> {
  const src = await shrinkImage(toBlob(String(object.src)));
  const image = new Image();
  image.src = src;
  await image.decode();
  return {
    ...object, src, width: image.naturalWidth, height: image.naturalHeight,
    scaleX: Number(object.width) / image.naturalWidth, scaleY: Number(object.height) / image.naturalHeight,
  };
}

/** Fill in what the file leaves out: diagrams are drawn again, foreign pictures made smaller. */
async function prepare(object: Json, theme: 'default' | 'dark', isForeign: boolean): Promise<Json> {
  if (Array.isArray(object.objects)) {
    const objects: Json[] = [];
    for (const child of object.objects as Json[]) objects.push(await prepare(child, theme, isForeign));
    return { ...object, objects };
  }
  if (object._isMermaid) {
    const src = await renderMermaidToDataUrl(String(object._mermaidCode), theme);
    if (!src) throw new DrawingFileError('broken');
    return { ...object, src };
  }
  return isForeign && object.src !== undefined ? shrunk(object) : object;
}

/** The box around all objects, and their length in the drawing. */
async function measure(objects: Json[]): Promise<{ box: Box; length: number }> {
  const made = (await util.enlivenObjects(structuredClone(objects))) as FabricObject[];
  const boxes = made.map((o) => o.getBoundingRect());
  const left = boxes.reduce((least, b) => Math.min(least, b.left), Infinity);
  const top = boxes.reduce((least, b) => Math.min(least, b.top), Infinity);
  const right = boxes.reduce((most, b) => Math.max(most, b.left + b.width), -Infinity);
  const bottom = boxes.reduce((most, b) => Math.max(most, b.top + b.height), -Infinity);
  const length = made.reduce((sum, o) => sum + JSON.stringify(o.toObject()).length, 0);
  return { box: { left, top, width: right - left, height: bottom - top }, length };
}

async function add(canvas: DrawingCanvas, file: File, at?: Point): Promise<number> {
  if (file.size > MAX_FILE_BYTES) throw new DrawingFileError('tooBig');
  const { objects, skipped, isForeign } = parseDrawingFile(await file.text());
  const background = (JSON.parse(canvas.getCanvasData()) as Json | undefined)?.background;
  const theme = isHexColor(background) && isLightBackground(background) ? 'default' : 'dark';
  const ready: Json[] = [];
  for (const object of objects) ready.push(await prepare(object, theme, isForeign));
  const { box, length } = await measure(ready);
  if (canvas.getCanvasData().length + length > MAX_DRAWING_LENGTH) throw new DrawingFileError('full');
  const view = canvas.getView();
  const middle = at ?? { x: view.left + view.width / 2, y: view.top + view.height / 2 };
  await canvas.addCopies(ready, { x: middle.x - box.left - box.width / 2, y: middle.y - box.top - box.height / 2 });
  if (box.width > view.width || box.height > view.height) canvas.zoomToFit();
  return skipped;
}

/** Add the content of a file, around `at` or in the middle of the visible part. */
export async function insertDrawingFile(canvas: DrawingCanvas, file: File, at?: Point): Promise<void> {
  if (isViewer()) return;
  try {
    const skipped = await add(canvas, file, at);
    say(skipped ? 'insertedSkipped' : 'inserted', false, skipped);
  } catch (err: unknown) {
    logger.warn({ err }, 'insertDrawingFile: could not insert');
    say(err instanceof DrawingFileError ? err.problem : 'broken', true);
  }
}

export function chooseDrawingFile(): Promise<File | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.excalidraw,application/json';
    input.onchange = () => resolve(input.files?.[0]);
    input.oncancel = () => resolve(undefined);
    input.click();
  });
}

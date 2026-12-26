/**
 * fileContent – what is in a chosen or dropped file: our own drawing or one from Excalidraw.
 */
import {
  checkObjects, DrawingFileError, FILE_TYPE, isJson, MAX_FILE_BYTES, readDrawing, type DrawingContent,
} from './drawingFile';
import { readExcalidraw } from './excalidraw';

/** `isForeign`: from another program, so pictures are as large as the original. */
export function parseDrawingFile(text: string): DrawingContent & { isForeign: boolean } {
  if (text.length > MAX_FILE_BYTES) throw new DrawingFileError('tooBig');
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    throw new DrawingFileError('broken');
  }
  if (!isJson(content)) throw new DrawingFileError('broken');
  let drawing: DrawingContent;
  if (content.type === FILE_TYPE) {
    drawing = readDrawing(content);
  } else if (content.type === 'excalidraw') {
    const { objects, skipped } = readExcalidraw(content);
    drawing = { objects: checkObjects(objects), skipped };
  } else {
    throw new DrawingFileError('broken');
  }
  if (drawing.objects.length === 0) throw new DrawingFileError('empty');
  return { ...drawing, isForeign: content.type === 'excalidraw' };
}

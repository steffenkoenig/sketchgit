/**
 * images – makes a picture small enough to be part of a drawing. A drawing is sent and stored as a
 * whole, so a photo as it comes from a camera would be far too large. Drawing it again also removes
 * what the file says about the place and the camera.
 */

/** Characters one picture may need in a drawing, about 110 KB. */
export const MAX_IMAGE_LENGTH = 150_000;
/** The server accepts drawings of up to 512 KB. The rest is reserved for further shapes. */
export const MAX_DRAWING_LENGTH = 460_000;
/** Pictures in one step */
export const MAX_IMAGES_AT_ONCE = 5;

const LONGEST_SIDE = 1600;
const SMALLEST_SIDE = 200;
const JPEG_QUALITIES = [0.85, 0.7, 0.55];
const SHRINK_STEP = 0.75;

export class ImageError extends Error {
  constructor(public readonly notice: 'pictureUnreadable' | 'pictureTooLarge' | 'pictureNoRoom') {
    super(notice);
  }
}

export const isImage = (file: File): boolean => file.type.startsWith('image/');

export function fitInto(width: number, height: number, longestSide: number): { width: number; height: number } {
  const scale = Math.min(1, longestSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new ImageError('pictureUnreadable'));
    reader.readAsDataURL(file);
  });
}

async function load(file: Blob): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = await readAsDataUrl(file);
  try {
    await image.decode();
  } catch {
    throw new ImageError('pictureUnreadable');
  }
  return image;
}

function draw(image: HTMLImageElement, longestSide: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  // An SVG without a size of its own reports 0.
  Object.assign(canvas, fitInto(image.naturalWidth || LONGEST_SIDE, image.naturalHeight || LONGEST_SIDE, longestSide));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function isTransparent(canvas: HTMLCanvasElement): boolean {
  const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data ?? [];
  for (let alpha = 3; alpha < pixels.length; alpha += 4) if (pixels[alpha] < 255) return true;
  return false;
}

/** The best version of a picture that fits into a drawing, as a data URL. */
export async function shrinkImage(file: Blob): Promise<string> {
  const image = await load(file);
  let hasTransparency: boolean | undefined;
  for (let side = LONGEST_SIDE; side >= SMALLEST_SIDE; side *= SHRINK_STEP) {
    const canvas = draw(image, side);
    // Text and drawings stay sharp as PNG, and are often small enough.
    const png = canvas.toDataURL('image/png');
    if (png.length <= MAX_IMAGE_LENGTH) return png;
    hasTransparency ??= isTransparent(canvas);
    if (hasTransparency) continue;
    for (const quality of JPEG_QUALITIES) {
      const jpeg = canvas.toDataURL('image/jpeg', quality);
      if (jpeg.length <= MAX_IMAGE_LENGTH) return jpeg;
    }
  }
  throw new ImageError('pictureTooLarge');
}

/** Let the user choose pictures from the device. */
export function chooseImages(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.oncancel = () => resolve([]);
    input.click();
  });
}

/** Pictures and drawing files can be dropped on the canvas. @returns a function that removes the listeners */
export function acceptDrops(element: HTMLElement, onDrop: (images: File[], event: DragEvent, others: File[]) => void): () => void {
  const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
  const over = (event: DragEvent) => {
    if (hasFiles(event)) event.preventDefault();
  };
  const drop = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    // Otherwise the browser leaves the page and opens the file.
    event.preventDefault();
    const files = [...(event.dataTransfer?.files ?? [])];
    onDrop(files.filter(isImage), event, files.filter((file) => !isImage(file)));
  };
  element.addEventListener('dragover', over);
  element.addEventListener('drop', drop);
  return () => {
    element.removeEventListener('dragover', over);
    element.removeEventListener('drop', drop);
  };
}

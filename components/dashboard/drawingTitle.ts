/** What a drawing is called in a list: its name, else its address, else the day it was made. Never its id. */
export function drawingTitle(
  drawing: { name: string | null; slug: string | null; createdAt: Date },
  untitled: (date: Date) => string,
): string {
  return drawing.name ?? drawing.slug ?? untitled(drawing.createdAt);
}

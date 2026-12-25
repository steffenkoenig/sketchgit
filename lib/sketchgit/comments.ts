/** Comments on the drawing, as the API returns them. */

/** Event on `document`: load the comments again. */
export const COMMENTS_CHANGED = 'sketchgit:commentsChanged';

export const MAX_COMMENT_LENGTH = 1000;
/** Per room, answers included. */
export const MAX_COMMENTS = 500;

export interface RoomComment {
  id: string;
  parentId: string | null;
  /** The place in the drawing, not on the screen. */
  x: number;
  y: number;
  text: string;
  /** Null when the account of the author has been deleted. */
  author: string | null;
  isGuest: boolean;
  isResolved: boolean;
  ts: number;
}

export interface CommentThread extends RoomComment {
  answers: RoomComment[];
}

/** Comments with their answers, both in the order they were written. */
export function threadsOf(comments: RoomComment[]): CommentThread[] {
  return comments
    .filter(({ parentId }) => parentId === null)
    .map((comment) => ({ ...comment, answers: comments.filter(({ parentId }) => parentId === comment.id) }));
}

type Size = { width: number; height: number };
const CARD_GAP = 8;
const PIN_SIZE = 30;

/** Where the card of a pin goes: beside it, inside the canvas. */
export function cardPosition(pin: { x: number; y: number }, card: Size, canvas: Size): { left: number; top: number } {
  const fitsRight = pin.x + PIN_SIZE + CARD_GAP + card.width + CARD_GAP <= canvas.width;
  const left = fitsRight ? pin.x + PIN_SIZE + CARD_GAP : pin.x - card.width - CARD_GAP;
  const inside = (value: number, size: number, room: number) =>
    Math.max(CARD_GAP, Math.min(value, room - size - CARD_GAP));
  return { left: inside(left, card.width, canvas.width), top: inside(pin.y - PIN_SIZE, card.height, canvas.height) };
}

"use client";
/**
 * CommentsLayer – pins on the drawing with comments behind them.
 *
 * The pins are elements above the canvas, not objects in it: comments are not part of the drawing, its
 * versions or its exports. They follow the drawing when the view moves.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { cardPosition, threadsOf, type CommentThread } from "@/lib/sketchgit/comments";
import type { ViewportTransform } from "@/lib/sketchgit/types";
import { NewCommentCard, ThreadCard, useAuthorName } from "./CommentCard";
import { useComments } from "./useComments";

type Point = { x: number; y: number };
/** What is open: a comment, the form for a new one at a place, or the choice of that place. */
type Open = { id: string } | { at: Point } | "placing" | null;

/** The view of the drawing. Every way to move it ends in the canvas, so this looks there once per frame. */
function useViewport(getViewport: () => ViewportTransform | null, isNeeded: boolean): ViewportTransform {
  const [viewport, setViewport] = useState<ViewportTransform>([1, 0, 0, 1, 0, 0]);
  useEffect(() => {
    if (!isNeeded) return;
    let frame = 0;
    const look = () => {
      const now = getViewport();
      if (now) setViewport((last) => (last.every((value, index) => value === now[index]) ? last : now));
      frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [getViewport, isNeeded]);
  return viewport;
}

function PlaceChooser({ onChoose, onCancel }: { onChoose: (at: Point) => void; onCancel: () => void }) {
  const t = useTranslations("comments");
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return (
    <button
      ref={ref}
      type="button"
      className="comment-place"
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        // With the keyboard there is no point: take the middle.
        const isKeyboard = e.detail === 0;
        onChoose(isKeyboard ? { x: box.width / 2, y: box.height / 2 } : { x: e.clientX - box.left, y: e.clientY - box.top });
      }}
    >
      <span>{t("place")}</span>
    </button>
  );
}

/** Puts the card beside its pin. */
function CardPlace({ pin, layer, children }: { pin: Point; layer: React.RefObject<HTMLDivElement | null>; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const card = ref.current?.firstElementChild;
    if (!(card instanceof HTMLElement) || !layer.current) return;
    const { left, top } = cardPosition(
      pin,
      { width: card.offsetWidth, height: card.offsetHeight },
      { width: layer.current.clientWidth, height: layer.current.clientHeight },
    );
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  });
  return <div ref={ref}>{children}</div>;
}

function Toolbar({ resolved, isShowingResolved, isPlacing, onPlace, onShowResolved }: {
  resolved: number; isShowingResolved: boolean; isPlacing: boolean; onPlace: () => void; onShowResolved: () => void;
}) {
  const t = useTranslations("comments");
  const resolvedLabel = isShowingResolved ? t("hideResolved") : t("showResolved", { count: resolved });
  return (
    <div id="commentbar">
      <button type="button" className="vbtn comment-write" aria-pressed={isPlacing} aria-label={t("add")} title={t("add")} onClick={onPlace}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5zM13 9v6M10 12h6" /></svg>
      </button>
      {resolved > 0 && (
        <button type="button" className="vbtn" aria-pressed={isShowingResolved} aria-label={resolvedLabel} title={resolvedLabel} onClick={onShowResolved}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5zM9.500 12l2.500 2.500 4.500-4.500" /></svg>
        </button>
      )}
    </div>
  );
}

function Pin({ thread, at, isOpen, onOpen }: { thread: CommentThread; at: Point; isOpen: boolean; onOpen: () => void }) {
  const t = useTranslations("comments");
  const nameOf = useAuthorName();
  return (
    <button
      type="button"
      className={`comment-pin${thread.isResolved ? " resolved" : ""}`}
      style={{ left: at.x, top: at.y }}
      aria-expanded={isOpen}
      aria-label={t("pin", { name: nameOf(thread), text: thread.text })}
      onClick={onOpen}
    >
      {thread.answers.length + 1}
    </button>
  );
}

export function CommentsLayer({ getViewport, isReady }: {
  getViewport: () => ViewportTransform | null;
  isReady: boolean;
}) {
  const { comments, add, resolve, remove } = useComments(isReady);
  const [open, setOpen] = useState<Open>(null);
  const [isShowingResolved, setIsShowingResolved] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const threads = useMemo(() => threadsOf(comments), [comments]);
  const viewport = useViewport(getViewport, isReady && (threads.length > 0 || open !== null));
  const [zoom, , , , left, top] = viewport;
  const onScreen = ({ x, y }: Point): Point => ({ x: x * zoom + left, y: y * zoom + top });
  const close = useCallback(() => setOpen(null), []);

  const openId = open !== null && typeof open === "object" && "id" in open ? open.id : null;
  const thread = threads.find(({ id }) => id === openId);
  const place = open !== null && typeof open === "object" && "at" in open ? open.at : null;
  const resolved = threads.filter(({ isResolved }) => isResolved).length;
  const pins = threads.filter(({ id, isResolved }) => !isResolved || isShowingResolved || id === openId);

  /** Closes the card when the change was saved. */
  const closeAfter = async (change: ReturnType<typeof add>) => {
    const error = await change;
    if (error === null) close();
    return error;
  };

  return (
    <>
      <div id="comments">
        {pins.map((pin) => (
          <Pin key={pin.id} thread={pin} at={onScreen(pin)} isOpen={pin.id === openId} onOpen={() => setOpen(pin.id === openId ? null : { id: pin.id })} />
        ))}
        {open === "placing" && (
          <PlaceChooser onCancel={close} onChoose={({ x, y }) => setOpen({ at: { x: (x - left) / zoom, y: (y - top) / zoom } })} />
        )}
      </div>
      <Toolbar
        resolved={resolved}
        isShowingResolved={isShowingResolved}
        isPlacing={open === "placing"}
        onPlace={() => setOpen(open === "placing" ? null : "placing")}
        onShowResolved={() => setIsShowingResolved(!isShowingResolved)}
      />
      <div id="comment-cards" ref={layer}>
        {place && (
          <CardPlace pin={onScreen(place)} layer={layer}>
            <NewCommentCard onClose={close} onSend={(text) => closeAfter(add({ ...place, text }))} />
          </CardPlace>
        )}
        {thread && (
          <CardPlace pin={onScreen(thread)} layer={layer}>
            <ThreadCard
              key={thread.id}
              thread={thread}
              onClose={close}
              onAnswer={(text) => add({ x: thread.x, y: thread.y, text, parentId: thread.id })}
              onResolve={() => (thread.isResolved ? resolve(thread.id, false) : closeAfter(resolve(thread.id, true)))}
              onDelete={() => closeAfter(remove(thread.id))}
            />
          </CardPlace>
        )}
      </div>
    </>
  );
}

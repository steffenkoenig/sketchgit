"use client";
/** The open comment with its answers, or the form for a new one. */
import React, { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { MAX_COMMENT_LENGTH, type CommentThread, type RoomComment } from "@/lib/sketchgit/comments";
import type { CommentError } from "./useComments";

export function useAuthorName(): (comment: RoomComment) => string {
  const t = useTranslations("comments");
  return ({ author }) => (author === null ? t("deletedAccount") : author || t("guest"));
}

function Entry({ comment }: { comment: RoomComment }) {
  const t = useTranslations("comments");
  const nameOf = useAuthorName();
  const format = useFormatter();
  const date = new Date(comment.ts);
  return (
    <article className="comment-entry">
      <header>
        <b>{nameOf(comment)}{comment.isGuest && comment.author ? ` (${t("guest")})` : ""}</b>
        <time dateTime={date.toISOString()}>{format.dateTime(date, { dateStyle: "short", timeStyle: "short" })}</time>
      </header>
      <p>{comment.text}</p>
    </article>
  );
}

function WriteForm({ label, onSend, children }: {
  label: string;
  /** Resolves to null when the comment was saved. */
  onSend: (text: string) => Promise<CommentError | null>;
  children?: React.ReactNode;
}) {
  const t = useTranslations("comments");
  const [text, setText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<CommentError | null>(null);

  const submit = async () => {
    if (!text.trim() || isSending) return;
    setIsSending(true);
    const result = await onSend(text);
    setIsSending(false);
    setError(result);
    if (result === null) setText("");
  };

  return (
    <form className="comment-write" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); } }}
        aria-label={label}
        placeholder={t("placeholder")}
        maxLength={MAX_COMMENT_LENGTH}
      />
      {error && <p className="comment-error" role="alert">{t(error)}</p>}
      <div className="comment-actions">
        <button type="submit" className="mbtn ok" disabled={!text.trim() || isSending}>{t("send")}</button>
        {children}
      </div>
    </form>
  );
}

function Card({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    // The text field, or the card itself for somebody who may only read.
    const field = ref.current?.querySelector("textarea");
    (field && field.offsetParent !== null ? field : ref.current)?.focus({ preventScroll: true });
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  return (
    <div
      ref={ref}
      className="comment-card"
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}
    >
      {children}
    </div>
  );
}

export function NewCommentCard({ onSend, onClose }: {
  onSend: (text: string) => Promise<CommentError | null>;
  onClose: () => void;
}) {
  const t = useTranslations("comments");
  return (
    <Card label={t("new")} onClose={onClose}>
      <WriteForm label={t("new")} onSend={onSend}>
        <button type="button" className="mbtn" onClick={onClose}>{t("cancel")}</button>
      </WriteForm>
    </Card>
  );
}

export function ThreadCard({ thread, onAnswer, onResolve, onDelete, onClose }: {
  thread: CommentThread;
  onAnswer: (text: string) => Promise<CommentError | null>;
  onResolve: () => Promise<CommentError | null>;
  onDelete: () => Promise<CommentError | null>;
  onClose: () => void;
}) {
  const t = useTranslations("comments");
  const nameOf = useAuthorName();
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<CommentError | null>(null);
  const run = async (action: () => Promise<CommentError | null>) => setError(await action());

  return (
    <Card label={t("thread", { name: nameOf(thread) })} onClose={onClose}>
      <button type="button" className="cp-close" onClick={onClose} aria-label={t("close")}>✕</button>
      {[thread, ...thread.answers].map((comment) => <Entry key={comment.id} comment={comment} />)}
      <WriteForm label={t("answer")} onSend={onAnswer}>
        <button type="button" className="mbtn" onClick={() => void run(onResolve)}>
          {t(thread.isResolved ? "reopen" : "resolve")}
        </button>
        <button type="button" className="mbtn end" onClick={() => (isAsking ? void run(onDelete) : setIsAsking(true))}>
          {t(isAsking ? "reallyDelete" : "delete")}
        </button>
      </WriteForm>
      {error && <p className="comment-error" role="alert">{t(error)}</p>}
    </Card>
  );
}

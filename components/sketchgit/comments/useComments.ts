"use client";
import { useCallback, useEffect, useState } from "react";
import { COMMENTS_CHANGED, type RoomComment } from "@/lib/sketchgit/comments";
import { loadPreferences } from "@/lib/sketchgit/userPreferences";

/** Why a comment was not saved. */
export type CommentError = "failed" | "full";

function url(id?: string): string {
  // Read when needed: the address changes when somebody joins another room.
  const room = new URLSearchParams(window.location.search).get("room") ?? "default";
  return `/api/rooms/${encodeURIComponent(room)}/comments${id === undefined ? "" : `/${encodeURIComponent(id)}`}`;
}

async function send(method: string, target: string, body?: object): Promise<CommentError | null> {
  try {
    const res = await fetch(target, {
      method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body),
    });
    if (res.ok) return null;
    return res.status === 409 ? "full" : "failed";
  } catch {
    return "failed";
  }
}

/** The comments of the room, kept up to date, and what can be done with them. */
export function useComments(isReady: boolean) {
  const [comments, setComments] = useState<RoomComment[]>([]);

  const load = useCallback(async () => {
    const target = url();
    const res = await fetch(target).catch(() => null);
    if (target !== url()) return; // The answer is about a room that was left meanwhile.
    if (res?.ok) setComments(((await res.json()) as { comments: RoomComment[] }).comments);
    else if (res) setComments([]); // No access (any more)
  }, []);

  useEffect(() => {
    if (!isReady) return;
    const reload = () => { void load(); };
    reload();
    document.addEventListener(COMMENTS_CHANGED, reload);
    return () => document.removeEventListener(COMMENTS_CHANGED, reload);
  }, [isReady, load]);

  const change = useCallback(async (request: Promise<CommentError | null>) => {
    const error = await request;
    if (error === null) await load();
    return error;
  }, [load]);

  const add = useCallback((comment: { x: number; y: number; text: string; parentId?: string }) =>
    change(send("POST", url(), { ...comment, guestName: loadPreferences()?.name ?? "" })), [change]);
  const resolve = useCallback((id: string, isResolved: boolean) =>
    change(send("PATCH", url(id), { isResolved })), [change]);
  const remove = useCallback((id: string) => change(send("DELETE", url(id))), [change]);

  return { comments, add, resolve, remove };
}

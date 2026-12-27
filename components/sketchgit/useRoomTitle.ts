"use client";
import { useEffect } from "react";
import { ROOM_JOINED } from "@/lib/sketchgit/accessEvents";

/** The name of the open drawing stands in the browser tab. */
export function useRoomTitle(): void {
  useEffect(() => {
    let latest = 0;
    const show = async () => {
      const request = ++latest;
      const roomId = new URLSearchParams(window.location.search).get("room");
      const res = roomId ? await fetch(`/api/rooms/${encodeURIComponent(roomId)}`).catch(() => null) : null;
      const name = res?.ok ? ((await res.json()) as { name?: string | null }).name : null;
      if (request === latest) document.title = name ? `${name} · SketchGit` : "SketchGit";
    };
    const onJoined = () => void show();
    document.addEventListener(ROOM_JOINED, onJoined);
    return () => document.removeEventListener(ROOM_JOINED, onJoined);
  }, []);
}

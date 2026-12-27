"use client";
import { useCallback, useEffect, useState } from "react";

export interface RoomInfo {
  name?: string | null;
  isPublic: boolean;
  /** The one who asks may change the settings. */
  isOwner: boolean;
  /** Rooms created without signing in have no owner. */
  hasOwner: boolean;
  /** Idle days after which the room is deleted; null when it is not. */
  retentionDays?: number | null;
}

/** What a dialog about a room has to know: null while loading, "missing" when nothing has been saved there yet. */
export function useRoomInfo(roomId: string | null, isOpen: boolean) {
  const [info, setInfo] = useState<RoomInfo | "missing" | "failed" | null>(null);

  const load = useCallback(async () => {
    if (!roomId) return;
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`).catch(() => null);
    if (res?.ok) setInfo((await res.json()) as RoomInfo);
    else setInfo(res?.status === 404 ? "missing" : "failed");
  }, [roomId]);

  useEffect(() => {
    if (!isOpen) return;
    setInfo(null);
    void load();
  }, [isOpen, load]);

  return { info, load };
}

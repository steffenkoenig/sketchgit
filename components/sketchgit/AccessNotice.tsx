"use client";
/** AccessNotice – tells somebody who cannot open the room, or has lost access to it, why and what to do. */
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ACCESS_DENIED, ROOM_JOINED } from "@/lib/sketchgit/accessEvents";
import { NEW_DRAWING_URL } from "@/lib/sketchgit/newDrawing";

export function AccessNotice() {
  const t = useTranslations("accessNotice");
  const [reason, setReason] = useState<string | null>(null);

  useEffect(() => {
    const show = (event: Event) => setReason((event as CustomEvent<{ reason: string }>).detail.reason);
    const hide = () => setReason(null);
    document.addEventListener(ACCESS_DENIED, show);
    document.addEventListener(ROOM_JOINED, hide);
    return () => {
      document.removeEventListener(ACCESS_DENIED, show);
      document.removeEventListener(ROOM_JOINED, hide);
    };
  }, []);

  if (!reason) return null;
  if (reason === "ROOM_DELETED") {
    return (
      <div id="accessNotice" role="alert">
        <strong>{t("deleted")}</strong>
        <a href={NEW_DRAWING_URL}>{t("newDrawing")}</a>
      </div>
    );
  }
  const callbackUrl = encodeURIComponent(window.location.pathname + window.location.search);
  return (
    <div id="accessNotice" role="alert">
      <strong>{t("title")}</strong>
      <span>{t("text")}</span>
      {reason === "PRIVATE_ROOM" && <a href={`/auth/signin?callbackUrl=${callbackUrl}`}>{t("signIn")}</a>}
    </div>
  );
}

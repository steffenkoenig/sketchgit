"use client";
/** RoomVisibility – the part of the room settings that says who can open the room. */
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRoomInfo, type RoomInfo } from "./useRoomInfo";

const CHOICES = ["public", "private"] as const;
type Choice = (typeof CHOICES)[number];
type Note = "saved.public" | "saved.private" | "failed";

/** Why the setting cannot be changed, as a message key. */
function obstacle(info: RoomInfo | "missing" | "failed"): string | null {
  if (info === "missing") return "missing";
  if (info === "failed") return "failed";
  if (!info.hasOwner) return "noOwner";
  if (!info.isOwner) return info.isPublic ? "ownerOnlyPublic" : "ownerOnlyPrivate";
  return null;
}

function VisibilityForm({ roomId, current, onSaved }: { roomId: string; current: Choice; onSaved: () => Promise<void> }) {
  const t = useTranslations("modal.visibility");
  const [choice, setChoice] = useState<Choice>(current);
  const [isSaving, setIsSaving] = useState(false);
  const [note, setNote] = useState<Note | null>(null);

  const save = async () => {
    setIsSaving(true);
    setNote(null);
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublic: choice === "public" }),
    }).catch(() => null);
    if (res?.ok) await onSaved();
    setNote(res?.ok ? `saved.${choice}` : "failed");
    setIsSaving(false);
  };

  return (
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <fieldset className="room-visibility" disabled={isSaving}>
        <legend className="sr-only">{t("title")}</legend>
        {CHOICES.map((value) => (
          <label key={value}>
            <input
              type="radio" name="roomVisibility" value={value}
              checked={choice === value} onChange={() => { setChoice(value); setNote(null); }}
            />
            <span>
              <strong>{t(`${value}.label`)}</strong>
              <span>{t(`${value}.effect`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {note && <p className="info-box" role={note === "failed" ? "alert" : "status"}>{t(note)}</p>}
      <div className="modal-actions">
        <button type="submit" className="mbtn ok" disabled={isSaving || choice === current}>{t("save")}</button>
      </div>
    </form>
  );
}

export function RoomVisibility({ roomId, isOpen }: { roomId: string; isOpen: boolean }) {
  const t = useTranslations("modal.visibility");
  const { info, load } = useRoomInfo(roomId, isOpen);
  const reason = info && obstacle(info);

  return (
    <section aria-labelledby="roomVisibilityTitle">
      <h3 id="roomVisibilityTitle" style={{ fontSize: "14px", margin: "0 0 8px" }}>{t("title")}</h3>
      {!info && <p>{t("loading")}</p>}
      {reason && <p className="info-box">{t(reason)}</p>}
      {info && !reason && typeof info === "object" && (
        <VisibilityForm roomId={roomId} current={info.isPublic ? "public" : "private"} onSaved={load} />
      )}
    </section>
  );
}

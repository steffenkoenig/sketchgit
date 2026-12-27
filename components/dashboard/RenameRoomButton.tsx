"use client";
/**
 * P049 – Rename a drawing in place. Enter saves, Escape cancels, and the focus goes back to the button.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MAX_ROOM_NAME } from "@/lib/api/roomName";

interface RenameRoomButtonProps {
  roomId: string;
  currentName: string | null;
  /** What the drawing is called in the list. */
  title: string;
}

export function RenameRoomButton({ roomId, currentName, title }: RenameRoomButtonProps) {
  const t = useTranslations("dashboard");
  const router = useRouter();
  const inputId = useId();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  useEffect(() => {
    if (wasEditing.current && !editing) button.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  function close() {
    setEditing(false);
    setError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      setError(res ? t("renameFailed") : t("offline"));
      return;
    }
    close();
    router.refresh();
  }

  if (!editing) {
    return (
      <button
        ref={button}
        type="button"
        onClick={() => { setName(currentName ?? ""); setEditing(true); }}
        className="min-h-11 text-xs text-slate-400 hover:text-violet-300 transition-colors"
        aria-label={t("renameLabel", { name: title })}
      >
        {t("rename")}
      </button>
    );
  }

  return (
    <form
      onSubmit={(event) => { void handleSubmit(event); }}
      onKeyDown={(event) => { if (event.key === "Escape") close(); }}
      className="flex flex-col gap-1 w-full"
    >
      <label htmlFor={inputId} className="text-[11px] text-slate-400">{t("name")}</label>
      <input
        id={inputId}
        type="text"
        value={name}
        maxLength={MAX_ROOM_NAME}
        onChange={(event) => setName(event.target.value)}
        className="w-full min-h-11 px-2 rounded-md bg-slate-800 border border-slate-600 text-slate-100 text-sm focus:border-violet-500"
        autoFocus
      />
      {error && <p role="alert" className="text-red-400 text-xs">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="flex-1 min-h-11 rounded text-xs bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white"
        >
          {saving ? t("saving") : t("save")}
        </button>
        <button
          type="button"
          onClick={close}
          className="flex-1 min-h-11 rounded text-xs border border-slate-600 text-slate-300 hover:bg-slate-800"
        >
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}

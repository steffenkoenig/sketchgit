"use client";
/**
 * Delete (owner) or leave (member) a drawing, after saying what happens for the others in it.
 * A native dialog keeps the focus inside, closes on Escape and gives the focus back.
 */
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { forgetRoom } from "@/lib/sketchgit/localData";

interface RemoveRoomButtonProps {
  roomId: string;
  slug: string | null;
  title: string;
  action: "delete" | "leave";
  memberCount: number;
}

function useRemoval({ roomId, slug, action }: Pick<RemoveRoomButtonProps, "roomId" | "slug" | "action">) {
  const t = useTranslations("dashboard");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove(): Promise<boolean> {
    setBusy(true);
    setError(null);
    const path = action === "delete" ? "" : "/members/me";
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}${path}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError(res ? t(`${action}.failed`) : t("offline"));
      return false;
    }
    // Nothing kept in this browser may bring it back, under either of its addresses.
    if (action === "delete") {
      await Promise.all([roomId, ...(slug ? [slug] : [])].map((id) => forgetRoom(id)));
    }
    router.refresh();
    return true;
  }

  return { busy, error, setError, remove };
}

export function RemoveRoomButton({ roomId, slug, title, action, memberCount }: RemoveRoomButtonProps) {
  const t = useTranslations("dashboard");
  const dialog = useRef<HTMLDialogElement>(null);
  const { busy, error, setError, remove } = useRemoval({ roomId, slug, action });
  const titleId = `remove-${roomId}`;

  return (
    <>
      <button
        type="button"
        onClick={() => { setError(null); dialog.current?.showModal(); }}
        className="min-h-11 text-xs text-slate-400 hover:text-red-400 transition-colors"
        aria-label={t(`${action}.label`, { name: title })}
      >
        {t(`${action}.button`)}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-slate-700 bg-slate-900 p-6 text-white backdrop:bg-black/60"
      >
        <p id={titleId} className="text-sm font-semibold mb-2 break-words">{t(`${action}.question`, { name: title })}</p>
        {action === "delete" && <p className="text-xs text-slate-300 mb-1">{t("delete.people", { count: memberCount })}</p>}
        <p className="text-xs text-slate-300 mb-4">{t(`${action}.others`)}</p>
        {error && <p role="alert" className="text-red-400 text-xs mb-3">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="flex-1 min-h-11 rounded-lg border border-slate-600 text-slate-200 text-sm hover:bg-slate-800"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => { void remove().then((done) => { if (done) dialog.current?.close(); }); }}
            className="flex-1 min-h-11 rounded-lg bg-red-600 text-white text-sm hover:bg-red-500 disabled:opacity-50"
          >
            {busy ? t(`${action}.busy`) : t(`${action}.confirm`)}
          </button>
        </div>
      </dialog>
    </>
  );
}

"use client";
/** DraftBar – says that unsaved changes are back, or that they no longer fit, and what can be done. */
import { useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { DRAFT_NOTICE, type DraftNotice } from "@/lib/sketchgit/draftNotice";

export function DraftBar() {
  const t = useTranslations("draft");
  const format = useFormatter();
  const [notice, setNotice] = useState<DraftNotice | null>(null);

  useEffect(() => {
    const show = (event: Event) => setNotice((event as CustomEvent<DraftNotice | null>).detail);
    document.addEventListener(DRAFT_NOTICE, show);
    return () => document.removeEventListener(DRAFT_NOTICE, show);
  }, []);

  if (!notice) return null;
  const isToday = new Date(notice.savedAt).toDateString() === new Date().toDateString();
  const time = format.dateTime(new Date(notice.savedAt), {
    hour: "2-digit", minute: "2-digit", ...(!isToday && { day: "numeric", month: "short" }),
  });
  const isBack = notice.kind === "restored";
  return (
    <div id="draftBar" role="status">
      <p>{t(isBack ? "back" : "conflict", { time })}</p>
      <div className="draft-actions">
        {isBack
          ? <button type="button" className="mbtn ok" onClick={notice.commit}>{t("commit")}</button>
          : <button type="button" className="mbtn ok" onClick={notice.saveFile}>{t("saveFile")}</button>}
        <button type="button" className="mbtn" onClick={() => notice.discard(t("discardQuestion", { time }), t("discard"))}>
          {t("discard")}
        </button>
        <button type="button" className="mbtn" aria-label={t("close")} title={t("close")} onClick={notice.close}>✕</button>
      </div>
    </div>
  );
}

"use client";

import type { MouseEvent } from "react";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import type { SketchGitCall } from "@/components/sketchgit/types";
import { NEW_DRAWING_URL } from "@/lib/sketchgit/newDrawing";

/**
 * A link, so that it can be opened in another tab. Somebody who is not signed in is asked first
 * when the drawing they would leave has something in it.
 */
export function NewDrawingButton({ call }: { call: SketchGitCall }) {
  const t = useTranslations("newDrawing");
  const { status } = useSession();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    const opensElsewhere = event.ctrlKey || event.metaKey || event.shiftKey;
    if (opensElsewhere || status === "authenticated") return;
    event.preventDefault();
    event.currentTarget.focus();
    call("askNewDrawing", { message: t("message"), confirmLabel: t("button") });
  }

  return (
    <a className="tbtn tbtn-new" id="tnew" href={NEW_DRAWING_URL} onClick={handleClick} aria-label={t("button")}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      <span className="tt" aria-hidden="true">{t("button")}</span>
    </a>
  );
}

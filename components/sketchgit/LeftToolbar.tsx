"use client";
/**
 * LeftToolbar – vertical drawing tool strip.
 *
 * P021: Wrapped with React.memo.
 * P025: Accessible labels and aria attributes.
 *
 * Only drawing tools live here. The zoom buttons are in ViewControls.
 * All per-shape style settings (stroke, fill, opacity, etc.) have been moved
 * to the contextual PropertiesPanel which appears when a tool or shape is selected.
 */

import React, { useEffect } from "react";
import { useTranslations } from "next-intl";
import type { SketchGitCall } from "@/components/sketchgit/types";
import { showToast } from "@/lib/sketchgit/ui/toast";
import { NOTICE_EVENT, type Notice } from "@/lib/sketchgit/canvas/notices";
import { NewDrawingButton } from "./NewDrawingButton";

/** Shows what the canvas has to tell about inserting and saving, which happens outside React. */
function useCanvasNotices() {
  const t = useTranslations("insertNotices");
  useEffect(() => {
    const show = (event: Event) => {
      const { key, isError, count } = (event as CustomEvent<Notice>).detail;
      showToast(t(key, { count: count ?? 0 }), isError);
    };
    document.addEventListener(NOTICE_EVENT, show);
    return () => document.removeEventListener(NOTICE_EVENT, show);
  }, [t]);
}

type LeftToolbarProps = {
  call: SketchGitCall;
};

export const LeftToolbar = React.memo(function LeftToolbar({ call }: LeftToolbarProps) {
  useCanvasNotices();
  const t = useTranslations("toolbar");
  return (
    <div
      id="toolbar"
      className="bg-slate-950/80"
      role="toolbar"
      aria-label={t("drawingTools")}
      aria-orientation="vertical"
    >
      <NewDrawingButton call={call} />
      <div className="tsep" role="separator"></div>
      <button className="tbtn on" id="tselect" onClick={() => call("setTool", "select")} aria-label={t("select")} aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 3l14 9-7 1-4 6z"/></svg>
        <span className="tt" aria-hidden="true">{t("select")}</span>
      </button>
      <div className="tsep" role="separator"></div>
      <button className="tbtn" id="tpen" onClick={() => call("setTool", "pen")} aria-label={t("pen")} aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
        <span className="tt" aria-hidden="true">{t("pen")}</span>
      </button>
      <button className="tbtn" id="tline" onClick={() => call("setTool", "line")} aria-label={t("line")} aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><line x1="5" y1="19" x2="19" y2="5"/></svg>
        <span className="tt" aria-hidden="true">{t("line")}</span>
      </button>
      <button className="tbtn" id="tarrow" onClick={() => call("setTool", "arrow")} aria-label={t("arrow")} aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><line x1="5" y1="19" x2="19" y2="5"/><polyline points="12 5 19 5 19 12"/></svg>
        <span className="tt" aria-hidden="true">{t("arrow")}</span>
      </button>
      <button className="tbtn" id="trect" onClick={() => call("setTool", "rect")} aria-label={t("rect")} aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
        <span className="tt" aria-hidden="true">{t("rect")}</span>
      </button>
      <button className="tbtn" id="tellipse" onClick={() => call("setTool", "ellipse")} aria-label={t("ellipse")} aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><ellipse cx="12" cy="12" rx="10" ry="6"/></svg>
        <span className="tt" aria-hidden="true">{t("ellipse")}</span>
      </button>
      <button className="tbtn" id="ttext" onClick={() => call("setTool", "text")} aria-label={t("text")} aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>
        <span className="tt" aria-hidden="true">{t("text")}</span>
      </button>
      <button className="tbtn" id="tmermaid" onClick={() => call("setTool", "mermaid")} aria-label={t('mermaid')} aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5"/><path d="M7 12h2l2-4 2 8 2-4h2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
        <span className="tt" aria-hidden="true">{t('mermaid')}</span>
      </button>
      <button className="tbtn" id="timage" onClick={() => call("insertImage")} aria-label={t("insertImage")}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
        <span className="tt" aria-hidden="true">{t("insertImage")}</span>
      </button>
      <button className="tbtn" id="tfile" onClick={() => call("insertDrawing")} aria-label={t("insertFile")}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><polyline points="14 3 14 8 19 8"/><path d="M12 11v6M9 14h6"/></svg>
        <span className="tt" aria-hidden="true">{t("insertFile")}</span>
      </button>
      <div className="tsep" role="separator"></div>
      <button className="tbtn" id="teraser" onClick={() => call("setTool", "eraser")} aria-label={t("eraser")} aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 20H7L3 16l13-13 7 7-3 3"/><line x1="6" y1="20" x2="19" y2="20"/></svg>
        <span className="tt" aria-hidden="true">{t("eraser")}</span>
      </button>
    </div>
  );
});

"use client";
/**
 * Zoom buttons in the corner of the canvas.
 *
 * They are not in the LeftToolbar: on a laptop screen that toolbar has no room for them and
 * scrolls without a visible scrollbar. They only change the view, so viewers can use them too.
 */

import React from "react";
import { useTranslations } from "next-intl";
import type { SketchGitCall } from "@/components/sketchgit/types";

const BUTTONS = [
  { method: "zoomOut", label: "zoomOut", icon: <path d="M5 12h14" /> },
  { method: "zoomIn", label: "zoomIn", icon: <path d="M5 12h14M12 5v14" /> },
  { method: "resetZoom", label: "resetView", icon: <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5" /> },
  { method: "zoomToFit", label: "zoomToFit", icon: <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5M8 9h8v6H8z" /> },
] as const;

export const ViewControls = React.memo(function ViewControls({ call }: { call: SketchGitCall }) {
  const t = useTranslations("toolbar");
  return (
    <div id="viewbar" role="group" aria-label={t("view")}>
      {BUTTONS.map(({ method, label, icon }) => (
        <button key={method} type="button" className="vbtn" onClick={() => call(method)} aria-label={t(label)} title={t(label)}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{icon}</svg>
        </button>
      ))}
    </div>
  );
});

"use client";
/** Menu in the top bar for the background of the drawing. */
import React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import type { SketchGitCall } from "@/components/sketchgit/types";
import { usePortalDropdown } from "@/components/sketchgit/usePortalDropdown";
import { BACKGROUND_PRESETS, DARK_BACKGROUND } from "@/lib/sketchgit/canvas/canvasBackground";

/** The canvas engine keeps this property in line with the drawing. */
function currentBackground(): string {
  return getComputedStyle(document.documentElement).getPropertyValue("--canvas-bg").trim() || DARK_BACKGROUND;
}

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: 16, height: 16, borderRadius: 4, border: "1px solid var(--bdr2)", background: color, flexShrink: 0 }}
    />
  );
}

/** Mounted while the menu is open, so it always starts with the current background. */
function BackgroundOptions({ call, close }: { call: SketchGitCall; close: () => void }) {
  const t = useTranslations("canvasBackground");
  const listRef = React.useRef<HTMLDivElement>(null);
  const [background] = React.useState(currentBackground);
  const customRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const list = listRef.current;
    (list?.querySelector<HTMLElement>("[aria-checked='true']") ?? list?.querySelector("button"))?.focus();
  }, []);

  // The native event fires once, when the colour is chosen. React's onChange fires for every colour
  // passed on the way, and each one would be a step in the undo history.
  React.useEffect(() => {
    const input = customRef.current;
    const onChosen = () => input && call("setBackground", input.value);
    input?.addEventListener("change", onChosen);
    return () => input?.removeEventListener("change", onChosen);
  }, [call]);

  function choose(color: string) {
    call("setBackground", color);
    close();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      close();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(listRef.current?.querySelectorAll<HTMLElement>("button, input") ?? []);
    const step = e.key === "ArrowDown" ? 1 : -1;
    const index = items.indexOf(document.activeElement as HTMLElement);
    items[(index + step + items.length) % items.length]?.focus();
  }

  return (
    <div ref={listRef} onKeyDown={onKeyDown}>
      <div role="radiogroup" aria-label={t("title")}>
        {BACKGROUND_PRESETS.map(({ name, color }) => (
          <button
            key={name}
            role="radio"
            aria-checked={color === background}
            className={`tb-dropdown-item${color === background ? " active-locale" : ""}`}
            onClick={() => choose(color)}
          >
            <Swatch color={color} />
            {t(name)}
          </button>
        ))}
      </div>
      <label className="tb-dropdown-item">
        <input
          type="color"
          ref={customRef}
          defaultValue={background}
          style={{ width: 16, height: 16, padding: 0, border: "none", background: "none", cursor: "pointer" }}
        />
        {t("custom")}
      </label>
    </div>
  );
}

export function CanvasBackgroundMenu({ call }: { call: SketchGitCall }) {
  const t = useTranslations("canvasBackground");
  const { open, setOpen, triggerRef, menuRef, menuStyle } = usePortalDropdown("left");

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div className="tb-dropdown">
      <button
        ref={triggerRef}
        className="topbtn"
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Swatch color="var(--canvas-bg)" />
        {t("title")}
      </button>
      {open && createPortal(
        <div ref={menuRef} className="tb-dropdown-menu open" style={menuStyle} role="dialog" aria-label={t("title")}>
          <BackgroundOptions call={call} close={close} />
        </div>,
        document.body,
      )}
    </div>
  );
}

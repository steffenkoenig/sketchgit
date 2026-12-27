"use client";
/**
 * AppTopbar – the horizontal top navigation bar.
 *
 * P021: Wrapped with React.memo. The `call` and `session` props are stable
 * references due to useCallback/useMemo in SketchGitApp.tsx, so this
 * component only re-renders when auth state actually changes.
 *
 * P025: Landmarks and accessible labels added to all controls.
 * P039: Export PNG/SVG/PDF grouped into a dropdown menu.
 * P050: All visible strings replaced with useTranslations calls.
 */

import React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { Session } from "next-auth";
import { signIn, signOut } from "next-auth/react";
import { useTranslations, useLocale } from "next-intl";
import type { SketchGitCall } from "@/components/sketchgit/types";
import { CanvasBackgroundMenu } from "@/components/sketchgit/CanvasBackgroundMenu";
import { usePortalDropdown } from "@/components/sketchgit/usePortalDropdown";
import { showToast } from "@/lib/sketchgit/ui/toast";
import { clearAllActions } from "@/lib/sketchgit/offline/offlineDb";
// Note: native <button> elements with .topbtn CSS class are used throughout instead of the
// shadcn/ui <Button> component because shadcn requires its own CSS variable definitions
// (--primary, --border, etc.) which are not part of this app's CSS variable system.

type AppTopbarProps = {
  call: SketchGitCall;
  session: Session | null;
  sessionStatus: "loading" | "authenticated" | "unauthenticated";
  getCanvasJson: () => string | null;
};

/* ── Inline SVG icon helpers ─────────────────────────────────────────────── */

function IconCollab() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5" cy="5" r="2.5"/>
      <circle cx="11" cy="5" r="2.5"/>
      <path d="M1 13c0-2.2 1.8-4 4-4h6c2.2 0 4 1.8 4 4"/>
    </svg>
  );
}

function IconMerge() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="4" cy="4" r="1.5"/>
      <circle cx="4" cy="12" r="1.5"/>
      <circle cx="12" cy="8" r="1.5"/>
      <path d="M4 5.5v5M4 5.5C4 8 12 8 12 8"/>
    </svg>
  );
}

function IconBranch() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="4" cy="4" r="1.5"/>
      <circle cx="4" cy="12" r="1.5"/>
      <circle cx="12" cy="4" r="1.5"/>
      <path d="M4 5.5v5M4 5.5C4 8 12 8 12 5.5"/>
    </svg>
  );
}

function IconCommit() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="8" r="3"/>
      <line x1="1" y1="8" x2="5" y2="8"/>
      <line x1="11" y1="8" x2="15" y2="8"/>
    </svg>
  );
}

function IconShare() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 2l3 3-3 3"/>
      <path d="M14 5H5.5A3.5 3.5 0 0 0 2 8.5V9"/>
      <path d="M5 14l-3-3 3-3"/>
      <path d="M2 11h8.5a3.5 3.5 0 0 0 3.5-3.5V7"/>
    </svg>
  );
}

function IconMembers() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="5" r="2.2"/>
      <path d="M2 13c0-2.2 1.8-4 4-4s4 1.8 4 4"/>
      <path d="M10.5 4.2a2.2 2.2 0 0 1 0 4.3"/>
      <path d="M13 13c0-1.8-1.2-3.3-2.8-3.8"/>
    </svg>
  );
}

function IconActivity() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="8" r="6"/>
      <path d="M8 5v3l2 1.5"/>
    </svg>
  );
}

/** P093 – room settings (password protection) entry point. */
function IconRoomSettings() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="10" height="7" rx="1.5"/>
      <path d="M5.5 7V4.8a2.5 2.5 0 0 1 5 0V7"/>
    </svg>
  );
}

function IconShapeLibrary() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="5" height="5" rx="1"/>
      <rect x="9" y="2" width="5" height="5" rx="1"/>
      <rect x="2" y="9" width="5" height="5" rx="1"/>
      <rect x="9" y="9" width="5" height="5" rx="1"/>
    </svg>
  );
}

function IconExport() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 2v8M5 7l3 3 3-3"/>
      <path d="M3 11v2h10v-2"/>
    </svg>
  );
}

function IconPng() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="2"/>
      <circle cx="5.5" cy="5.5" r="1" fill="currentColor" stroke="none"/>
      <path d="M2 10l3-3 2.5 2.5L10 7l4 4"/>
    </svg>
  );
}

function IconSvg() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 3L4 8l4 5M8 3l4 5-4 5"/>
      <path d="M3 8h10"/>
    </svg>
  );
}

function IconPdf() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 2H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V6z"/>
      <polyline points="10,2 10,6 14,6"/>
      <line x1="5" y1="9" x2="11" y2="9"/>
      <line x1="5" y1="11" x2="9" y2="11"/>
    </svg>
  );
}

function IconGlobe() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="8" r="6"/>
      <path d="M8 2c-1.7 2-2.5 4-2.5 6s.8 4 2.5 6M8 2c1.7 2 2.5 4 2.5 6S9.7 14 8 14"/>
      <line x1="2" y1="8" x2="14" y2="8"/>
    </svg>
  );
}

function IconChevronDown() {
  return (
    <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="2,3 5,7 8,3"/>
    </svg>
  );
}

/* ── Available locales ───────────────────────────────────────────────────── */

const LOCALES: { code: string; flag: string; label: string }[] = [
  { code: "en", flag: "🇬🇧", label: "English" },
  { code: "de", flag: "🇩🇪", label: "Deutsch" },
];

/* ── ExportDropdown ──────────────────────────────────────────────────────── */

async function performExportFetch(
  format: string,
  roomId: string,
  theme: string,
  canvasJsonStr: string | null,
  t: (key: string) => string
): Promise<Response | null> {
  const base = `/api/rooms/${encodeURIComponent(roomId)}/export`;
  if (canvasJsonStr !== null) {
    let canvasJson: unknown;
    try {
      canvasJson = JSON.parse(canvasJsonStr);
    } catch {
      showToast(t("errors.EXPORT_FAILED"), true);
      return null;
    }
    // Loaded on demand like the diagram renderer it uses.
    const { withDrawableDiagrams } = await import("@/lib/sketchgit/canvas/exportDiagrams");
    canvasJson = await withDrawableDiagrams(canvasJson, theme === "light");
    return await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ canvasJson, format, theme }),
    });
  }
  return await fetch(`${base}?format=${format}&theme=${theme}`);
}

async function handleExportResponse(res: Response, format: string, roomId: string): Promise<void> {
  if (!res.ok) {
    const body: unknown = await res.json().catch(() => null);
    const msg =
      body !== null && typeof body === "object" && "message" in body && typeof (body as Record<string, unknown>).message === "string"
        ? (body as { message: string }).message
        : res.statusText;
    showToast(`⚠ ${msg}`, true);
    return;
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = `canvas-${roomId}.${format}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
}

function useExportLogic(getCanvasJson: () => string | null, setOpen: (open: boolean) => void) {
  const [busy, setBusy] = React.useState(false);
  const t = useTranslations();

  async function doExport(format: string) {
    if (busy) return;
    setBusy(true);
    setOpen(false);
    try {
      if (format === "file") {
        // The name holds the date only, so the file does not tell the room.
        const { saveDrawingFile } = await import("@/lib/sketchgit/canvas/insertDrawing");
        saveDrawingFile(getCanvasJson() ?? "{}", `drawing-${new Date().toISOString().slice(0, 10)}`);
        return;
      }
      // Read the live room ID from the URL bar at click time.
      // useSearchParams() from Next.js is frozen at the server-rendered URL
      // and does not update when the canvas engine calls history.replaceState()
      // after the WebSocket welcome message — so we bypass it here to always
      // use the actual current room ID.
      const params = new URLSearchParams(window.location.search);
      const roomId = params.get("room") || "default";
      const theme = document.documentElement.classList.contains("theme-light") ? "light" : "dark";

      // Prefer POST with the live canvas JSON so the export succeeds even when
      // the room has not been persisted to the database (e.g. dbEnsureRoom
      // failed transiently on the WebSocket server).
      const canvasJsonStr = getCanvasJson();

      const res = await performExportFetch(format, roomId, theme, canvasJsonStr, t);
      if (res) {
        await handleExportResponse(res, format, roomId);
      }
    } catch {
      showToast(t("errors.EXPORT_FAILED"), true);
    } finally {
      setBusy(false);
    }
  }

  return { busy, doExport, t };
}

function ExportDropdown({ getCanvasJson }: { getCanvasJson: () => string | null }) {
  const { open, setOpen, triggerRef, menuRef, menuStyle } = usePortalDropdown("left");
  const { busy, doExport, t } = useExportLogic(getCanvasJson, setOpen);

  const items = [
    { format: "png", label: t("toolbar.exportPng"), icon: <IconPng /> },
    { format: "svg", label: t("toolbar.exportSvg"), icon: <IconSvg /> },
    { format: "pdf", label: t("toolbar.exportPdf"), icon: <IconPdf /> },
    { format: "file", label: t("toolbar.saveFile"), icon: <IconExport /> },
  ];

  return (
    <div className="tb-dropdown">
      <button
        ref={triggerRef}
        className="topbtn"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("topbar.export")}
        disabled={busy}
      >
        <IconExport />
        {busy ? "…" : t("topbar.export")}
        <IconChevronDown />
      </button>
      {open && createPortal(
        <div ref={menuRef} className="tb-dropdown-menu open" style={menuStyle} role="menu">
          {items.map(({ format, label, icon }) => (
            <button
              key={format}
              className="tb-dropdown-item"
              role="menuitem"
              aria-label={label}
              disabled={busy}
              onClick={() => { void doExport(format); }}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

/* ── LocaleDropdown ──────────────────────────────────────────────────────── */

function useLocaleDropdownLogic(
  menuRef: React.RefObject<HTMLDivElement | null>,
  triggerRef: React.RefObject<HTMLButtonElement | null>,
  setOpen: (open: boolean) => void
) {
  const locale = useLocale();

  function switchLocale(code: string) {
    if (code === locale) {
      setOpen(false);
      return;
    }
    document.cookie = `NEXT_LOCALE=${code}; path=/; max-age=31536000; SameSite=Lax`;
    window.location.reload();
  }

  function handleMenuKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const items = menuRef.current?.querySelectorAll<HTMLButtonElement>("[role='menuitemradio']");
    if (!items || items.length === 0) return;
    const focused = document.activeElement as HTMLButtonElement;
    const idx = Array.from(items).indexOf(focused);

    if (e.key === "Escape") {
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      items[idx === -1 ? 0 : (idx + 1) % items.length].focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (idx === -1) return;
      items[(idx - 1 + items.length) % items.length].focus();
    }
  }

  return { locale, switchLocale, handleMenuKeyDown };
}

function LocaleDropdown() {
  const t = useTranslations();
  const { open, setOpen, triggerRef, menuRef, menuStyle } = usePortalDropdown("right");
  const { locale, switchLocale, handleMenuKeyDown } = useLocaleDropdownLogic(menuRef, triggerRef, setOpen);

  const current = LOCALES.find((l) => l.code === locale) ?? LOCALES[0];

  return (
    <div className="tb-dropdown" aria-label={t("topbar.language")}>
      <button
        ref={triggerRef}
        className="topbtn xs"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t("topbar.language")}: ${current.label}`}
      >
        <IconGlobe />
        <span>{current.flag} {current.code.toUpperCase()}</span>
        <IconChevronDown />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          className="tb-dropdown-menu open"
          style={menuStyle}
          role="menu"
          aria-label={t("topbar.language")}
          onKeyDown={handleMenuKeyDown}
        >
          {LOCALES.map(({ code, flag, label }) => (
            <button
              key={code}
              role="menuitemradio"
              aria-checked={code === locale}
              className={`tb-dropdown-item${code === locale ? " active-locale" : ""}`}
              onClick={() => switchLocale(code)}
            >
              <span className="tb-locale-flag" aria-hidden="true">{flag}</span>
              {label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}

/* ── ThemeToggle ─────────────────────────────────────────────────────────── */

/**
 * P078 – Theme toggle button.
 * Stores the user's choice in a `THEME` cookie.
 * Applies `theme-light` class to `<html>` immediately for instant feedback.
 */
function ThemeToggle({ call }: { call: SketchGitCall }) {
  const t = useTranslations();
  // P091 – the initial value must be deterministic and match the
  // server-rendered HTML exactly (server always assumes dark absent a
  // cookie — see app/layout.tsx's `themeClass`), or React throws a
  // hydration-mismatch error (#418) whenever a first-time visitor's
  // browser/OS actually prefers light mode. Reading matchMedia here during
  // the initial render — even via a lazy useState initializer — runs at
  // hydration time and so must equal the server's blind guess, which it
  // won't whenever the browser prefers light. Correct the state safely
  // in a useEffect below, which runs only after hydration completes and
  // is never compared against server output.
  const [isDark, setIsDark] = React.useState<boolean>(true);

  React.useEffect(() => {
    const cookie = document.cookie.match(/THEME=(\w+)/)?.[1];
    if (cookie) {
      setIsDark(cookie !== "light");
    } else {
      setIsDark(!window.matchMedia("(prefers-color-scheme: light)").matches);
    }
    // Only on mount — this effect exists to correct the client's initial
    // guess after hydration, not to keep re-syncing on every render.
  }, []);

  function toggle() {
    const nextDark = !isDark;
    setIsDark(nextDark);
    const theme = nextDark ? "dark" : "light";
    document.cookie = `THEME=${theme}; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.classList.toggle("theme-light", !nextDark);
    call("followTheme");
  }

  return (
    <button
      onClick={toggle}
      className="topbtn xs"
      aria-label={isDark ? t("topbar.switchToLight") : t("topbar.switchToDark")}
      aria-pressed={!isDark}
      title={isDark ? t("topbar.switchToLight") : t("topbar.switchToDark")}
    >
      {isDark ? "☀" : "🌙"}
    </button>
  );
}

/* ── AppTopbar ───────────────────────────────────────────────────────────── */

function AppLogo() {
  return (
    <div className="logo" aria-label="SketchGit application logo">
      <div className="logo-badge" aria-hidden="true">⌥</div>
      SketchGit
    </div>
  );
}

function BranchSelector({ call }: { call: SketchGitCall }) {
  return (
    <>
      <button
        className="branch-selector"
        id="currentBranchBtn"
        onClick={() => call("openBranchModal")}
        aria-label="Current branch — click to switch branches"
        aria-haspopup="dialog"
      >
        <div className="dot" id="currentBranchDot" style={{ background: "var(--a1)" }} aria-hidden="true"></div>
        <span id="currentBranchName" aria-live="polite">main</span>
        <span style={{ color: "var(--tx3)", marginLeft: "2px" }} aria-hidden="true">▾</span>
      </button>
      <span
        style={{ fontSize: "10px", color: "var(--tx3)" }}
        id="headSHA"
        role="status"
        aria-label="Current HEAD commit SHA"
        aria-live="polite"
      ></span>
    </>
  );
}

function CollabActions({ call, t }: { call: SketchGitCall; t: (key: string) => string }) {
  return (
    <>
      <div className="avatar-row" id="avatarRow" aria-label="Connected peers" role="list"></div>
      <div className="live-ind" id="liveInd" style={{ display: "none" }} role="status" aria-label="Live collaboration active" aria-live="polite"></div>
      <button
        className="topbtn"
        onClick={() => call("toggleCollabPanel")}
        aria-label="Toggle collaboration panel"
        aria-haspopup="dialog"
      >
        <IconCollab />
        {t("topbar.collab")}
      </button>
    </>
  );
}

function BranchActions({ call, t, session }: { call: SketchGitCall; t: (key: string) => string; session: Session | null }) {
  return (
    <>
      <button
        className="topbtn danger"
        onClick={() => call("openMergeModal")}
        id="mergeBtn"
        aria-label="Open merge branch dialog"
        aria-haspopup="dialog"
      >
        <IconMerge />
        {t("topbar.merge")}
      </button>
      <button
        className="topbtn"
        onClick={() => call("openBranchCreate")}
        aria-label="Create a new branch"
        aria-haspopup="dialog"
      >
        <IconBranch />
        {t("topbar.branch")}
      </button>
      <button
        className="topbtn primary"
        onClick={() => call("openCommitModal")}
        id="commitBtn"
        aria-label="Commit current drawing changes"
        aria-haspopup="dialog"
      >
        <IconCommit />
        {t("topbar.commit")}
      </button>
      {session?.user && (
        <button
          className="topbtn"
          onClick={() => call("openShareModal")}
          aria-label="Open share links dialog"
          aria-haspopup="dialog"
        >
          <IconShare />
          {t("topbar.share")}
        </button>
      )}
      {session?.user && (
        <button
          className="topbtn"
          onClick={() => call("openMembersModal")}
          aria-label="Open room members dialog"
          aria-haspopup="dialog"
        >
          <IconMembers />
          {t("topbar.members")}
        </button>
      )}
      {session?.user && (
        <button
          className="topbtn"
          onClick={() => call("openActivityModal")}
          aria-label={t("topbar.openActivity")}
          aria-haspopup="dialog"
        >
          <IconActivity />
          {t("topbar.activity")}
        </button>
      )}
      {session?.user && (
        <button
          className="topbtn"
          onClick={() => call("openRoomSettingsModal")}
          aria-label="Open room settings dialog"
          aria-haspopup="dialog"
        >
          <IconRoomSettings />
          {t("topbar.roomSettings")}
        </button>
      )}
      {session?.user && (
        <button
          className="topbtn"
          onClick={() => call("openShapeLibraryModal")}
          aria-label="Open shape library dialog"
          aria-haspopup="dialog"
        >
          <IconShapeLibrary />
          {t("topbar.shapeLibrary")}
        </button>
      )}
    </>
  );
}

function AuthSection({ session, sessionStatus, t }: { session: Session | null; sessionStatus: "loading" | "authenticated" | "unauthenticated"; t: (key: string) => string }) {
  if (sessionStatus === "loading") return null;
  if (session?.user) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        <Link
          href="/dashboard"
          style={{
            display: "flex", alignItems: "center", gap: "6px",
            background: "var(--s2)", border: "1px solid var(--bdr)",
            borderRadius: "6px", padding: "3px 10px",
            fontSize: "12px", color: "var(--tx)", textDecoration: "none",
            cursor: "pointer",
          }}
          aria-label={`Go to My Drawings (signed in as ${session.user.name ?? session.user.email})`}
        >
          <span aria-hidden="true">👤</span>
          <span style={{ maxWidth: "100px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {session.user.name ?? session.user.email}
          </span>
        </Link>
        <button
          className="topbtn"
          onClick={() => {
            // P092 GDPR – clear locally-queued offline actions on sign-out
            // (not just account deletion) so they don't persist for the
            // next person to use this browser/device.
            void clearAllActions();
            void signOut({ callbackUrl: "/" });
          }}
          aria-label="Sign out of SketchGit"
        >{t("topbar.signOut")}</button>
      </div>
    );
  }
  return (
    <button
      className="topbtn"
      onClick={() => signIn()}
      aria-label="Sign in or create a SketchGit account"
    >{t("topbar.signIn")}</button>
  );
}

export const AppTopbar = React.memo(function AppTopbar({ call, session, sessionStatus, getCanvasJson }: AppTopbarProps) {
  const t = useTranslations();

  return (
    <header id="topbar" role="banner" aria-label="Application toolbar">
      <AppLogo />
      <BranchSelector call={call} />

      <div className="sep" role="separator" aria-orientation="vertical"></div>

      <CollabActions call={call} t={t} />
      <BranchActions call={call} t={t} session={session} />
      <ExportDropdown getCanvasJson={getCanvasJson} />
      <CanvasBackgroundMenu call={call} />

      <div className="sep" role="separator" aria-orientation="vertical"></div>

      <LocaleDropdown />
      <ThemeToggle call={call} />

      <div className="sep" role="separator" aria-orientation="vertical"></div>

      <AuthSection session={session} sessionStatus={sessionStatus} t={t} />
    </header>
  );
});

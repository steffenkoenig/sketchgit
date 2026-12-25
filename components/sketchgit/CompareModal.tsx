"use client";
/**
 * CompareModal – shows what a commit changed, or what changed since it.
 *
 * Opened by the canvas side with the event "sketchgit:openCompareModal".
 */

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { openModal, closeModal } from "@/lib/sketchgit/ui/modals";
import { compareDrawings, isSame, type DrawingChanges } from "@/lib/sketchgit/git/compareDrawings";
import type { CompareRequest } from "@/lib/sketchgit/types";

const MODAL_ID = "compareModal";
const KINDS = ["added", "changed", "removed"] as const;

type Mode = "previous" | "current";
type Result = { changes: DrawingChanges; pictures: { before: string; after: string } };

/** The two versions to compare, older first. */
function versionsOf(request: CompareRequest, mode: Mode): [string, string] {
  return mode === "previous" && request.previous !== null
    ? [request.previous, request.commit]
    : [request.commit, request.current];
}

function Changes({ changes }: { changes: DrawingChanges }) {
  const t = useTranslations("compare");
  if (isSame(changes)) return <p className="info-box" role="status">{t("same")}</p>;
  return (
    <ul className="compare-legend" role="status">
      {KINDS.map((kind) => changes[kind].length > 0 && (
        <li key={kind}><span className={`compare-mark ${kind}`} aria-hidden="true" />{t(kind, { count: changes[kind].length })}</li>
      ))}
      {changes.hasNewBackground && <li>{t("background")}</li>}
      {changes.hasNewOrder && <li>{t("order")}</li>}
    </ul>
  );
}

function Pictures({ result, mode }: { result: Result; mode: Mode }) {
  const t = useTranslations("compare");
  const captions = mode === "previous" ? ["before", "after"] as const : ["commit", "now"] as const;
  return (
    <div className="compare-pictures">
      {[result.pictures.before, result.pictures.after].map((src, index) => (
        <figure key={captions[index]}>
          <figcaption>{t(captions[index])}</figcaption>
          {/* A data URL: next/image could not make it any smaller. */}
          <img src={src} alt={t(captions[index])} width={640} height={440} />
        </figure>
      ))}
    </div>
  );
}

export function CompareModal() {
  const t = useTranslations("compare");
  const [request, setRequest] = useState<CompareRequest | null>(null);
  const [mode, setMode] = useState<Mode>("previous");
  const [result, setResult] = useState<Result | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const close = useCallback(() => setRequest(null), []);

  useEffect(() => {
    const open = (e: Event) => {
      const detail = (e as CustomEvent<CompareRequest>).detail;
      setMode(detail.previous === null ? "current" : "previous");
      setRequest(detail);
    };
    document.addEventListener("sketchgit:openCompareModal", open);
    return () => document.removeEventListener("sketchgit:openCompareModal", open);
  }, []);

  const isOpen = request !== null;
  useEffect(() => {
    if (isOpen) openModal(MODAL_ID, close);
    else closeModal(MODAL_ID);
  }, [isOpen, close]);

  useEffect(() => {
    setResult(null);
    setHasFailed(false);
    if (!request) return;
    let isCurrent = true;
    const [before, after] = versionsOf(request, mode);
    // Loaded on demand like the canvas engine, because it needs Fabric.js.
    void import("@/lib/sketchgit/canvas/comparisonPictures")
      .then(async ({ drawComparison }) => {
        const changes = compareDrawings(before, after);
        const pictures = await drawComparison(before, after, changes);
        if (isCurrent) setResult({ changes, pictures });
      })
      .catch(() => { if (isCurrent) setHasFailed(true); });
    return () => { isCurrent = false; };
  }, [request, mode]);

  return (
    <div className={`overlay${isOpen ? " open" : ""}`} id={MODAL_ID} role="dialog" aria-modal="true" aria-labelledby="compareModalTitle">
      <div className="modal compare">
        <h2 id="compareModalTitle">{t("title")}</h2>
        <p className="compare-message">{request?.message}</p>
        <div className="compare-modes" role="group" aria-label={t("mode")}>
          {request?.previous !== null && (
            <button type="button" className="mbtn" aria-pressed={mode === "previous"} onClick={() => setMode("previous")}>{t("withPrevious")}</button>
          )}
          <button type="button" className="mbtn" aria-pressed={mode === "current"} onClick={() => setMode("current")}>{t("withCurrent")}</button>
        </div>
        {hasFailed && <p className="info-box error" role="alert">{t("failed")}</p>}
        {!hasFailed && !result && <p role="status">{t("loading")}</p>}
        {result && <Changes changes={result.changes} />}
        {result && <Pictures result={result} mode={mode} />}
        <div className="modal-actions">
          <button type="button" className="mbtn" onClick={close}>{t("close")}</button>
        </div>
      </div>
    </div>
  );
}

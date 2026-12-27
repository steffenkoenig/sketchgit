"use client";

import { useTranslations } from "next-intl";
import type { SketchGitCall } from "../types";

export function ConfirmModal({ call }: { call: SketchGitCall }) {
  const t = useTranslations("confirmDialog");
  return (
    <div className="overlay" id="confirmModal" role="dialog" aria-modal="true" aria-labelledby="confirmModalTitle">
      <div className="modal">
        <h2 id="confirmModalTitle">⚠ {t("title")}</h2>
        <p id="confirmModalMessage" className="info-box"></p>
        <div className="modal-actions">
          <button className="mbtn" onClick={() => call("cancelConfirm")}>{t("cancel")}</button>
          <button className="mbtn" id="confirmModalCopyBtn" hidden onClick={() => call("copyPeerId")}>
            {t("copyLink")}
          </button>
          <button className="mbtn warn" id="confirmModalOkBtn" onClick={() => call("acceptConfirm")}>
            {t("confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}

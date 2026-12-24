"use client";

import { FormEvent, useState } from "react";
import { useTranslations } from "next-intl";

type Failure = "sendFailed" | "invalidCode" | "locked" | "networkError";

/** POSTs JSON and returns the response, or null when the server cannot be reached. */
async function postJson(url: string, body: object): Promise<Response | null> {
  try {
    return await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return null;
  }
}

/**
 * Turns e-mail 2FA on and off. Both directions are confirmed with a code sent to
 * the account's address.
 */
export function TwoFactorSettings({ initialEnabled }: { initialEnabled: boolean }) {
  const t = useTranslations("twoFactorSettings");
  const [enabled, setEnabled] = useState(initialEnabled);
  const [loading, setLoading] = useState(false);
  const [showCodeInput, setShowCodeInput] = useState(false);
  const [code, setCode] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);

  const requestCode = async () => {
    setFailure(null);
    setLoading(true);
    const res = await postJson("/api/auth/2fa/enable", { enable: !enabled });
    if (res?.ok) {
      const { codeSent } = (await res.json()) as { codeSent: boolean };
      // No code: the setting was already changed elsewhere, e.g. in another tab.
      if (codeSent) setShowCodeInput(true);
      else setEnabled(!enabled);
    } else {
      setFailure(!res ? "networkError" : res.status === 429 ? "locked" : "sendFailed");
    }
    setLoading(false);
  };

  const closeCodeInput = () => {
    setShowCodeInput(false);
    setCode("");
    setFailure(null);
  };

  const confirmCode = async (e: FormEvent) => {
    e.preventDefault();
    setFailure(null);
    setLoading(true);
    const res = await postJson("/api/auth/2fa/verify", { code, enable: !enabled });
    if (res?.ok) {
      setEnabled(!enabled);
      closeCodeInput();
    } else {
      setFailure(!res ? "networkError" : res.status === 429 ? "locked" : "invalidCode");
    }
    setLoading(false);
  };

  return (
    <section className="mt-12 pt-8 border-t border-slate-800" aria-labelledby="securitySettingsHeading">
      <h2 id="securitySettingsHeading" className="text-xl font-semibold mb-4">{t("heading")}</h2>

      <div className="bg-[#12121a] border border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-medium">{t("title")}</h3>
            <p className="text-sm text-slate-400 mt-1">
              {t(enabled ? "enabledDescription" : "disabledDescription")}
            </p>
          </div>
          <button
            type="button"
            onClick={requestCode}
            disabled={loading || showCodeInput}
            className={`px-4 py-2 rounded-md font-medium text-sm transition-colors whitespace-nowrap ml-4 ${
              enabled
                ? "bg-slate-800 text-slate-200 hover:bg-slate-700"
                : "bg-violet-600 text-white hover:bg-violet-500"
            }`}
          >
            {t(loading && !showCodeInput ? "processing" : enabled ? "disable" : "enable")}
          </button>
        </div>

        {failure && <p role="alert" className="text-red-400 text-sm mt-3">{t(failure)}</p>}

        {showCodeInput && (
          <form
            onSubmit={confirmCode}
            className="mt-4 p-4 border border-violet-800/50 bg-violet-900/10 rounded-lg"
          >
            <label htmlFor="twoFactorCode" className="block text-sm font-medium mb-2">
              {t("codeLabel")}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                id="twoFactorCode"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value.trim())}
                placeholder="123456"
                className="bg-[#0a0a0f] border border-slate-700 rounded p-2 text-white w-32 focus:border-violet-500 focus:outline-none"
                maxLength={6}
              />
              <button
                type="submit"
                disabled={loading || code.length !== 6}
                className="bg-violet-600 hover:bg-violet-500 text-white px-4 py-2 rounded font-medium disabled:opacity-50"
              >
                {t(loading ? "verifying" : enabled ? "verifyDisable" : "verifyEnable")}
              </button>
              <button
                type="button"
                onClick={closeCodeInput}
                className="text-slate-400 hover:text-slate-200 text-sm ml-2"
              >
                {t("cancel")}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

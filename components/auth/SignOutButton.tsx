"use client";

import { signOut } from "next-auth/react";
import { useTranslations } from "next-intl";
import { clearLocalData } from "@/lib/sketchgit/localData";

export function SignOutButton() {
  const t = useTranslations("dashboard");
  return (
    <button
      onClick={() => { void clearLocalData().then(() => signOut({ callbackUrl: "/" })); }}
      className="text-sm text-slate-400 hover:text-white px-3 py-1.5 rounded-lg hover:bg-slate-800 transition-colors"
    >
      {t("signOut")}
    </button>
  );
}

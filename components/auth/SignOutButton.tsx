"use client";

import { signOut } from "next-auth/react";
import { clearLocalData } from "@/lib/sketchgit/localData";

export function SignOutButton() {
  return (
    <button
      onClick={() => { void clearLocalData().then(() => signOut({ callbackUrl: "/" })); }}
      className="text-sm text-slate-400 hover:text-white px-3 py-1.5 rounded-lg hover:bg-slate-800 transition-colors"
    >
      Sign out
    </button>
  );
}

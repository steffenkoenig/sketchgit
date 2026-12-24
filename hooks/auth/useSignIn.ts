import { useState, FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

export function useSignIn() {
  const t = useTranslations();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCallbackUrl = searchParams.get("callbackUrl") ?? "/";
  const callbackUrl = rawCallbackUrl.startsWith("/") && !rawCallbackUrl.startsWith("//") && !rawCallbackUrl.startsWith("/\\")
    ? rawCallbackUrl
    : "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [show2fa, setShow2fa] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  /** Signs in without a 2FA code (which makes the server send one) unless `withCode` is set. */
  async function attemptSignIn(withCode: boolean) {
    setError(null);
    setNotice(null);
    setLoading(true);

    let result: Awaited<ReturnType<typeof signIn>>;
    try {
      const payload: Record<string, string> = { email, password };
      if (withCode) payload.code = code;
      result = await signIn("credentials", { ...payload, redirect: false });
    } catch {
      // next-auth cannot parse the rate limiter's 429 response and throws.
      setError(t("auth.signIn.tryAgainLater"));
      return;
    } finally {
      setLoading(false);
    }

    if (!result?.error) {
      router.push(callbackUrl);
      return;
    }

    // Auth.js v5 reports `error: "CredentialsSignin"` and puts the custom error class' `code` into `result.code`.
    switch (result.code) {
      case "2FA_REQUIRED":
        if (show2fa) setNotice(t("auth.signIn.codeResent"));
        setCode("");
        setShow2fa(true);
        break;
      case "INVALID_2FA_CODE":
        setError(t("auth.signIn.invalid2faCode"));
        break;
      case "2FA_LOCKED":
        setError(t("auth.signIn.twoFactorLocked"));
        break;
      case "2FA_EMAIL_FAILED":
        setError(t("auth.signIn.twoFactorEmailFailed"));
        break;
      default:
        setError(t("auth.signIn.invalidCredentials"));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await attemptSignIn(show2fa);
  }

  async function handleResendCode() {
    await attemptSignIn(false);
  }

  async function handleGitHub() {
    await signIn("github", { callbackUrl });
  }

  return {
    email,
    setEmail,
    password,
    setPassword,
    code,
    setCode,
    show2fa,
    error,
    notice,
    loading,
    callbackUrl,
    handleSubmit,
    handleResendCode,
    handleGitHub,
  };
}

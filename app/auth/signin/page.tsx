"use client";

/**
 * /auth/signin – Custom sign-in page.
 *
 * Supports email + password credentials and GitHub OAuth.
 * Anonymous users can dismiss the page and return to the canvas.
 */
import { Suspense, FormEvent } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSignIn } from "../../../hooks/auth/useSignIn";

function AuthHeader() {
  const t = useTranslations();
  return (
    <div style={{ textAlign: "center" }}>
      <div className="auth-logo-badge" aria-hidden="true">⌥</div>
      <h1>{t("auth.signIn.title")}</h1>
      <p className="auth-subtitle">
        {t("auth.signIn.orPrefix")}{" "}
        <Link href="/" className="auth-link">
          {t("auth.orContinueAnonymously")}
        </Link>
      </p>
    </div>
  );
}

function GitHubButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations();
  return (
    <button onClick={onClick} className="auth-btn-secondary">
      <svg viewBox="0 0 24 24" style={{ width: "16px", height: "16px", fill: "currentColor" }}>
        <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
      </svg>
      {t("auth.continueWithGithub")}
    </button>
  );
}

type CredentialsFormProps = {
  email: string;
  setEmail: (email: string) => void;
  password: string;
  setPassword: (password: string) => void;
  error: string | null;
  loading: boolean;
  handleSubmit: (e: FormEvent) => void;
};

function CredentialsForm({
  email,
  setEmail,
  password,
  setPassword,
  error,
  loading,
  handleSubmit,
}: CredentialsFormProps) {
  const t = useTranslations();
  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      {error && (
        <p className="auth-error">{error}</p>
      )}

      <div>
        <label className="auth-label" htmlFor="email">{t("auth.emailLabel")}</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="auth-input"
          placeholder={t("auth.emailPlaceholder")}
        />
      </div>

      <div>
        <label className="auth-label" htmlFor="password">{t("auth.signIn.passwordLabel")}</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="auth-input"
          placeholder={t("auth.passwordPlaceholder")}
        />
      </div>

      <button type="submit" disabled={loading} className="auth-btn">
        {loading ? t("auth.signIn.signingIn") : t("auth.signIn.submit")}
      </button>
    </form>
  );
}

function AuthFooter({ callbackUrl }: { callbackUrl: string }) {
  const t = useTranslations();
  return (
    <>
      <p className="auth-footer">
        <Link href="/auth/forgot-password" className="auth-link">
          {t("auth.signIn.forgotPassword")}
        </Link>
      </p>
      <p className="auth-footer">
        {t("auth.signIn.noAccount")}{" "}
        <Link
          href={`/auth/register${callbackUrl !== "/" ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`}
          className="auth-link"
        >
          {t("auth.signIn.createOne")}
        </Link>
      </p>
    </>
  );
}

type TwoFactorFormProps = {
  code: string;
  setCode: (code: string) => void;
  error: string | null;
  notice: string | null;
  loading: boolean;
  handleSubmit: (e: FormEvent) => void;
  handleResendCode: () => void;
};

function TwoFactorForm({
  code,
  setCode,
  error,
  notice,
  loading,
  handleSubmit,
  handleResendCode,
}: TwoFactorFormProps) {
  const t = useTranslations();
  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      {error && (
        <p className="auth-error" role="alert">{error}</p>
      )}
      {notice && (
        <p className="auth-subtitle" role="status">{notice}</p>
      )}

      <div>
        <label className="auth-label" htmlFor="code">{t("auth.signIn.twoFactorLabel")}</label>
        <input
          id="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="auth-input"
          placeholder="123456"
        />
      </div>

      <button type="submit" disabled={loading} className="auth-btn">
        {loading ? t("auth.signIn.verifying") : t("auth.signIn.verify")}
      </button>
      <button type="button" onClick={handleResendCode} disabled={loading} className="auth-btn-secondary">
        {t("auth.signIn.resendCode")}
      </button>
    </form>
  );
}

function SignInForm() {
  const t = useTranslations();
  const {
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
  } = useSignIn();

  if (show2fa) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div style={{ textAlign: "center", marginBottom: "20px" }}>
            <div className="auth-logo-badge" aria-hidden="true">🔒</div>
            <h1 style={{ marginTop: "10px" }}>{t("auth.signIn.twoFactorTitle")}</h1>
            <p className="auth-subtitle">{t("auth.signIn.twoFactorSubtitle")}</p>
          </div>
          <TwoFactorForm
            code={code}
            setCode={setCode}
            error={error}
            notice={notice}
            loading={loading}
            handleSubmit={handleSubmit}
            handleResendCode={handleResendCode}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <AuthHeader />

        <GitHubButton onClick={handleGitHub} />

        <div className="auth-divider">{t("auth.or")}</div>

        <CredentialsForm
          email={email}
          setEmail={setEmail}
          password={password}
          setPassword={setPassword}
          error={error}
          loading={loading}
          handleSubmit={handleSubmit}
        />

        <AuthFooter callbackUrl={callbackUrl} />
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}

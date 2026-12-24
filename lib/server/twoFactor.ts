/**
 * Creates an e-mail 2FA code and sends it. Shared by sign-in and the dashboard setting.
 */
import { createTwoFactorToken } from "@/lib/db/userRepository";
import { sendEmail } from "@/lib/server/email";

/** "locked": too many wrong codes, no new one until the pending code expires. */
export type SendTwoFactorCodeResult = "sent" | "locked" | "failed";

export async function sendTwoFactorCode(email: string): Promise<SendTwoFactorCodeResult> {
  const token = await createTwoFactorToken(email);
  if (token === null) return "locked";

  const result = await sendEmail({
    to: email,
    subject: "Your SketchGit 2FA Verification Code",
    html: `<p>Your Two-Factor Authentication code is:</p>
<h2>${token}</h2>
<p>This code is valid for 10 minutes. If you did not request this, you can safely ignore this email.</p>`,
  });
  // "not_configured" is local development without an e-mail provider, not a failure.
  return !result.sent && result.reason === "error" ? "failed" : "sent";
}

/**
 * `authorize` of the Auth.js credentials provider: password, then the e-mail 2FA code.
 */
import { CredentialsSignin } from "next-auth";
import { z } from "zod";
import { verifyCredentials, verifyTwoFactorToken } from "@/lib/db/userRepository";
import { sendTwoFactorCode } from "@/lib/server/twoFactor";

/** Error whose `code` reaches the client as `result.code` of signIn(). */
class TwoFactorError extends CredentialsSignin {
  constructor(public code: string) {
    super();
  }
}

/**
 * Auth.js passes the raw request body on, and that body may be JSON. Only strings may get
 * through: an object such as `{"code": {"not": ""}}` would become a Prisma filter that
 * matches any pending code.
 */
const CredentialsSchema = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
  code: z.string().optional(),
});

export async function authorizeCredentials(credentials: unknown) {
  const parsed = CredentialsSchema.safeParse(credentials);
  if (!parsed.success) return null;
  const { email, password, code } = parsed.data;

  const user = await verifyCredentials(email, password);
  if (!user?.email) return null;

  if (user.twoFactorEnabled) {
    if (!code) {
      const result = await sendTwoFactorCode(user.email);
      if (result === "locked") throw new TwoFactorError("2FA_LOCKED");
      if (result === "failed") throw new TwoFactorError("2FA_EMAIL_FAILED");
      throw new TwoFactorError("2FA_REQUIRED");
    }
    if (!(await verifyTwoFactorToken(user.email, code.trim()))) {
      throw new TwoFactorError("INVALID_2FA_CODE");
    }
  }

  return { id: user.id, email: user.email, name: user.name };
}

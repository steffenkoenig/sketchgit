/**
 * POST /api/auth/2fa/enable
 *
 * Starts turning e-mail 2FA on or off: sends a code to the account's address.
 * The change itself happens in /api/auth/2fa/verify. Turning 2FA off needs a code
 * too, otherwise a stolen session would be enough to remove the second factor.
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { getTwoFactorStatus } from "@/lib/db/userRepository";
import { auth } from "@/lib/auth";
import { sendTwoFactorCode } from "@/lib/server/twoFactor";

const Schema = z.object({
  enable: z.boolean(),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.email || !session?.user?.id) {
    return apiError(ApiErrorCode.UNAUTHENTICATED, "Unauthorized", 401);
  }

  const body: unknown = await req.json().catch(() => null);
  if (body === null) {
    return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  }
  const v = validate(Schema, body);
  if (!v.success) return v.response;

  if ((await getTwoFactorStatus(session.user.id)) === v.data.enable) {
    return NextResponse.json({ message: "Nothing to change.", codeSent: false });
  }

  const result = await sendTwoFactorCode(session.user.email);
  if (result === "locked") {
    return apiError(ApiErrorCode.RATE_LIMITED, "Too many wrong codes. Please try again later.", 429);
  }
  if (result === "failed") {
    return apiError(ApiErrorCode.INTERNAL_ERROR, "Failed to send 2FA email.", 500);
  }
  return NextResponse.json({ message: "Verification code sent.", codeSent: true });
}

/**
 * POST /api/auth/2fa/verify
 *
 * Turns e-mail 2FA on (default) or off after checking the code sent by /api/auth/2fa/enable.
 */
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { verifyTwoFactorToken, setTwoFactorEnabled } from "@/lib/db/userRepository";
import { auth } from "@/lib/auth";

const Schema = z.object({
  code: z.string().length(6),
  enable: z.boolean().default(true),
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

  const { code, enable } = v.data;

  const isValid = await verifyTwoFactorToken(session.user.email, code);

  if (!isValid) {
    return apiError(ApiErrorCode.FORBIDDEN, "Invalid or expired verification code.", 403);
  }

  await setTwoFactorEnabled(session.user.id, enable);

  return NextResponse.json({ message: `2FA ${enable ? "enabled" : "disabled"} successfully.` });
}

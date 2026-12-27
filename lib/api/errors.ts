/**
 * Standardised API error codes and response helper.
 *
 * P068 – All API route handlers return errors in a consistent
 * `{ code, message, details? }` shape rather than plain English strings.
 * This enables:
 *   - Stable client-side error matching (code never changes, message may)
 *   - Localised error messages via `t(`errors.${code}`)` in next-intl
 *   - Typed OpenAPI error response schemas
 *
 * Usage:
 *   return apiError(ApiErrorCode.NOT_FOUND, 'Room not found', 404);
 *   return apiError(ApiErrorCode.VALIDATION_ERROR, 'Invalid input', 422, details);
 */
import { NextResponse } from "next/server";

// ─── Error code registry ──────────────────────────────────────────────────────

export const ApiErrorCode = {
  // ── Auth ──────────────────────────────────────────────────────────────────
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  EMAIL_IN_USE: "EMAIL_IN_USE",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  INVALID_RESET_TOKEN: "INVALID_RESET_TOKEN",
  PASSWORD_REQUIRED: "PASSWORD_REQUIRED",
  // ── Resources ────────────────────────────────────────────────────────────
  NOT_FOUND: "NOT_FOUND",
  ROOM_NOT_FOUND: "ROOM_NOT_FOUND",
  SLUG_ALREADY_TAKEN: "SLUG_ALREADY_TAKEN",
  // ── Validation ───────────────────────────────────────────────────────────
  VALIDATION_ERROR: "VALIDATION_ERROR",
  INVALID_JSON: "INVALID_JSON",
  // ── Export ───────────────────────────────────────────────────────────────
  EXPORT_FAILED: "EXPORT_FAILED",
  CANVAS_NOT_FOUND: "CANVAS_NOT_FOUND",
  TOO_MANY_COMMENTS: "TOO_MANY_COMMENTS",
  // ── Canvas schema versioning (P085) ─────────────────────────────────────
  SCHEMA_VERSION_TOO_NEW: "SCHEMA_VERSION_TOO_NEW",
  // ── Invitations (P066) ───────────────────────────────────────────────────
  INVITATION_EXPIRED: "INVITATION_EXPIRED",
  INVITATION_EXHAUSTED: "INVITATION_EXHAUSTED",
  INVITATION_INVALID: "INVITATION_INVALID",
  // ── Share links (P091) ───────────────────────────────────────────────────
  SHARE_LINK_EXPIRED: "SHARE_LINK_EXPIRED",
  SHARE_LINK_EXHAUSTED: "SHARE_LINK_EXHAUSTED",
  SHARE_LINK_INVALID: "SHARE_LINK_INVALID",
  SHARE_LINK_FORBIDDEN: "SHARE_LINK_FORBIDDEN",
  // ── Room passwords (P093) ─────────────────────────────────────────────────
  // Deliberately distinct from PASSWORD_REQUIRED above (that one means
  // "confirm your account password" for account deletion) — reusing it here
  // would show the wrong message on a room's password prompt.
  // ROOM_PASSWORD_REQUIRED: informational — returned by any room-scoped route
  //   when the caller hasn't unlocked the room yet (no attempt made).
  // ROOM_PASSWORD_INCORRECT: returned only by the unlock route itself, after
  //   a submitted password fails verification — a distinct message from the
  //   above ("this room needs a password" vs. "that password was wrong").
  ROOM_DELETED: "ROOM_DELETED",
  ROOM_PASSWORD_REQUIRED: "ROOM_PASSWORD_REQUIRED",
  ROOM_PASSWORD_INCORRECT: "ROOM_PASSWORD_INCORRECT",
  ROOM_NOT_PASSWORD_PROTECTED: "ROOM_NOT_PASSWORD_PROTECTED",
  // ── Server ────────────────────────────────────────────────────────────────
  INTERNAL_ERROR: "INTERNAL_ERROR",
  WS_UNAVAILABLE: "WS_UNAVAILABLE",
  RATE_LIMITED: "RATE_LIMITED",
} as const;

/** Union type of all valid error code string literals. */
export type ApiErrorCodeValue = (typeof ApiErrorCode)[keyof typeof ApiErrorCode];

export interface ApiErrorBody {
  code: ApiErrorCodeValue;
  /** Human-readable description (English). Primarily for logging/debugging. */
  message: string;
  /** Optional structured details, e.g. Zod validation issues. */
  details?: unknown;
}

/**
 * Returns a `NextResponse` with a standardised `ApiErrorBody` JSON body.
 *
 * @param code    - Machine-readable error code from `ApiErrorCode`
 * @param message - Human-readable English description
 * @param status  - HTTP status code
 * @param details - Optional extra context (e.g. Zod flatten output)
 */
export function apiError(
  code: ApiErrorCodeValue,
  message: string,
  status: number,
  details?: unknown,
  headers?: Record<string, string>,
): NextResponse<ApiErrorBody> {
  return NextResponse.json({ code, message, details }, { status, headers });
}

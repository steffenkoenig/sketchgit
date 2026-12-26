/**
 * lib/server/shareLinkTokens.ts
 *
 * P091 – Cryptographic helpers for granular share-link tokens and the share cookie.
 *
 * Token strategy (mirrors P066 invitationTokens.ts):
 *   • Token stored in DB = 32 random bytes hex-encoded (64 chars), unguessable.
 *   • URL embeds an HMAC-SHA256 over (token:roomId:scope:expiresAt) to allow
 *     cheap server-side tampering detection before the DB lookup.
 *
 * Share-cookie strategy:
 *   • `GET /api/share/[token]` adds the id of the link to a signed HttpOnly cookie.
 *   • Cookie format: `<base64url_payload>.<hmac_hex>`
 *   • roomAccess.ts looks the links up when somebody has no other access to a room.
 *
 * Note: `node:` import prefix is the established convention in this codebase
 * (see lib/server/invitationTokens.ts) and requires Node.js ≥ 14.18.
 *
 * Secret resolution order: SHARE_LINK_SECRET → INVITATION_SECRET → AUTH_SECRET
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// ─── Secret ───────────────────────────────────────────────────────────────────

function getSecret(): string {
  const s =
    process.env.SHARE_LINK_SECRET ??
    process.env.INVITATION_SECRET ??
    process.env.AUTH_SECRET;
  if (!s) {
    throw new Error(
      "No secret configured for share-link signing. Set SHARE_LINK_SECRET, INVITATION_SECRET, or AUTH_SECRET.",
    );
  }
  return s;
}

// ─── Token helpers ────────────────────────────────────────────────────────────

/**
 * Generate a cryptographically random share-link token.
 * Returns a 64-character hex string (32 random bytes).
 */
export function generateShareLinkToken(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Compute an HMAC-SHA256 signature over (token:roomId:scope:expiresAt).
 * `expiresAt` is either a unix-ms timestamp or `null` (no expiry → "never").
 * Returns a 64-character hex string.
 */
export function signShareLinkToken(
  token: string,
  roomId: string,
  scope: string,
  expiresAt: number | null,
): string {
  return createHmac("sha256", getSecret())
    .update(`${token}:${roomId}:${scope}:${expiresAt ?? "never"}`)
    .digest("hex");
}

/**
 * Verify an HMAC signature using constant-time comparison (P054).
 * Returns `false` if the signature is wrong or lengths differ.
 */
export function verifyShareLinkSignature(
  token: string,
  roomId: string,
  scope: string,
  expiresAt: number | null,
  signature: string,
): boolean {
  const expected = signShareLinkToken(token, roomId, scope, expiresAt);
  if (expected.length !== signature.length) return false;
  try {
    return timingSafeEqual(
      Buffer.from(expected, "hex"),
      Buffer.from(signature, "hex"),
    );
  } catch {
    return false;
  }
}

// ─── Share cookie ─────────────────────────────────────────────────────────────

const COOKIE_NAME = "sketchgit_share_links";
/**
 * The cookie only says which links the browser has opened. Whether a link still works, and what it
 * allows, is looked up on every request, so the cookie can outlast a long session.
 */
const COOKIE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;
/** Keeps the cookie small. The links opened longest ago are forgotten first. */
const MAX_LINKS = 20;

export { COOKIE_NAME as SHARE_COOKIE_NAME, COOKIE_MAX_AGE_SECONDS as SHARE_COOKIE_MAX_AGE_SECONDS };

const signCookie = (json: string) => createHmac("sha256", getSecret()).update(`share-links:${json}`).digest();

/** The ids of the share links the browser has opened, the latest first. */
export function shareLinkIds(cookieValue: string | undefined): string[] {
  const [json, signature] = (cookieValue ?? "").split(".");
  if (!json || !signature) return [];
  const expected = signCookie(json);
  const received = Buffer.from(signature, "hex");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return [];
  try {
    const ids = JSON.parse(Buffer.from(json, "base64url").toString("utf8")) as unknown;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** The cookie value after opening one more link. */
export function addShareLink(cookieValue: string | undefined, linkId: string): string {
  const ids = [linkId, ...shareLinkIds(cookieValue).filter((id) => id !== linkId)].slice(0, MAX_LINKS);
  const json = Buffer.from(JSON.stringify(ids)).toString("base64url");
  return `${json}.${signCookie(json).toString("hex")}`;
}

// ─── Permission → MemberRole mapper ──────────────────────────────────────────

/** Map a `SharePermission` string to the corresponding `MemberRole` string. */
export function mapPermissionToRole(
  permission: "ADMIN" | "BRANCH_CREATE" | "WRITE" | "VIEW",
): "OWNER" | "EDITOR" | "COMMITTER" | "VIEWER" {
  switch (permission) {
    case "ADMIN":         return "OWNER";
    case "BRANCH_CREATE": return "EDITOR";
    case "WRITE":         return "COMMITTER";
    case "VIEW":          return "VIEWER";
  }
}

/** What a guest may do in the shared part of a room. Managing the room takes a membership. */
export function roleOfGuest(permission: "ADMIN" | "BRANCH_CREATE" | "WRITE" | "VIEW"): "EDITOR" | "COMMITTER" | "VIEWER" {
  return permission === "ADMIN" ? "EDITOR" : (mapPermissionToRole(permission) as "EDITOR" | "COMMITTER" | "VIEWER");
}

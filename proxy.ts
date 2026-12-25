/**
 * Next.js proxy (replaces "middleware" in Next.js 16).
 *
 * - Rate-limits authentication endpoints to prevent brute-force attacks.
 *   P046: When REDIS_URL is set, uses a Redis INCR+EXPIRE fixed-window counter
 *   shared across all instances. Falls back to the in-process Map when Redis is
 *   absent or unavailable (fail-open).
 * - Protects /dashboard: unauthenticated users are redirected to /auth/signin.
 * - P056: Generates a per-request nonce and sets a nonce-based CSP header,
 *   replacing `'unsafe-inline'` for script-src and style-src.
 * - All other routes (including the canvas app) are publicly accessible so
 *   that anonymous users experience no friction.
 *
 * - Exports are limited too, at three times the rate of the endpoints above.
 *
 * Limits are configurable via RATE_LIMIT_MAX (default 10) and
 * RATE_LIMIT_WINDOW (default 60 seconds). Set DISABLE_RATE_LIMIT=true to
 * bypass rate limiting in test environments.
 */
import { auth } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { apiError, ApiErrorCode } from "@/lib/api/errors";

import { getRedisClient } from "@/lib/redis";
import { randomBytes } from "node:crypto";
import { buildCsp } from "@/lib/server/csp";
import { clientIpFromHeaders } from "@/lib/server/clientIp";

// ── In-process fixed-window rate limiter ─────────────────────────────────────

interface WindowEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, WindowEntry>();

// Sweep out expired entries when the store exceeds this size to bound memory
// usage without a background timer (opportunistic GC on each request).
const MAX_STORE_ENTRIES = 10_000;

const RATE_LIMITED_PATHS = new Set([
  "/api/auth/register",
  "/api/auth/signin",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  // Credentials sign-in (password + 2FA code) and the 2FA endpoints: a 6-digit code must not be guessable.
  "/api/auth/callback/credentials",
  "/api/auth/2fa/enable",
  "/api/auth/2fa/verify",
]);

// P093 – room-unlock is a dynamic route (roomId is a path segment, not a
// literal), so it can't live in the static RATE_LIMITED_PATHS set above.
const ROOM_UNLOCK_PATH_RE = /^\/api\/rooms\/[^/]+\/unlock$/;

// Rendering is expensive, but people export more often than they sign in.
const EXPORT_PATH_RE = /^\/api\/rooms\/[^/]+\/export$/;
const EXPORT_LIMIT_FACTOR = 3;

function isRateLimitedPath(pathname: string): boolean {
  return RATE_LIMITED_PATHS.has(pathname) || ROOM_UNLOCK_PATH_RE.test(pathname) || EXPORT_PATH_RE.test(pathname);
}

function getRateLimit(): { max: number; windowMs: number } {
  const max = parseInt(process.env.RATE_LIMIT_MAX ?? "10", 10);
  const windowSec = parseInt(process.env.RATE_LIMIT_WINDOW ?? "60", 10);
  return {
    max: Number.isFinite(max) && max > 0 ? max : 10,
    windowMs: Number.isFinite(windowSec) && windowSec > 0 ? windowSec * 1000 : 60_000,
  };
}

// ── P046 – Redis fixed-window rate limit helper ───────────────────────────────

/**
 * Atomic Redis fixed-window counter using a Lua script.
 * INCR and EXPIRE are executed atomically so the key can never be left
 * without a TTL (which would cause permanent rate-limiting on crash).
 * Returns `{ limited: false }` on any Redis error (fail-open).
 */
const RATE_LIMIT_LUA = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return count
`;

async function applyRateLimitRedis(
  key: string,
  max: number,
  windowMs: number,
): Promise<{ limited: boolean; retryAfterSec: number }> {
  const redis = getRedisClient();
  if (!redis) return { limited: false, retryAfterSec: 0 };
  try {
    const windowSec = Math.ceil(windowMs / 1000);
    const count = await redis.eval(RATE_LIMIT_LUA, 1, key, String(windowSec)) as number;
    if (count > max) {
      const ttl = await redis.ttl(key);
      return { limited: true, retryAfterSec: Math.max(ttl, 0) };
    }
    return { limited: false, retryAfterSec: 0 };
  } catch {
    // Redis unavailable → fail-open (allow request, do not block traffic).
    return { limited: false, retryAfterSec: 0 };
  }
}

function applyRateLimitInMemory(
  key: string,
  max: number,
  windowMs: number,
): NextResponse | null {
  const now = Date.now();

  // Opportunistic cleanup: when the store is over the cap, first evict all
  // expired entries.  If it is still over the cap afterwards (e.g. under an
  // IP-spoofing flood where all keys are within an active window), evict entries
  // in insertion order (oldest first – Map preserves insertion order) until we
  // are back under the limit.  This is O(n) and avoids a sort.
  if (store.size > MAX_STORE_ENTRIES) {
    let overflow = store.size - MAX_STORE_ENTRIES;
    const oldKeys = new Array(overflow);
    let oldKeysCount = 0;

    for (const [k, v] of store) {
      if (now >= v.resetAt) {
        store.delete(k);
        overflow--;
      } else if (oldKeysCount < overflow) {
        oldKeys[oldKeysCount++] = k;
      }
    }

    for (let i = 0; i < overflow; i++) {
      store.delete(oldKeys[i]);
    }
  }

  const entry = store.get(key);
  if (!entry || now >= entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }

  entry.count += 1;
  if (entry.count > max) {
    const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
    return apiError(
      ApiErrorCode.RATE_LIMITED,
      "Too many requests. Please try again later.",
      429,
      undefined,
      {
        "Retry-After": String(retryAfterSec),
        "X-RateLimit-Limit": String(max),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": String(Math.ceil(entry.resetAt / 1000)),
      }
    );
  }
  return null;
}

function applyRateLimit(req: NextRequest): NextResponse | null | Promise<NextResponse | null> {
  if (process.env.DISABLE_RATE_LIMIT === "true") return null;

  const { max, windowMs } = getRateLimit();
  const isExport = EXPORT_PATH_RE.test(req.nextUrl.pathname);
  // Exports are counted per client across all rooms; a room id can be anything.
  const scope = isExport ? "export" : req.nextUrl.pathname;
  const limit = isExport ? max * EXPORT_LIMIT_FACTOR : max;
  return checkRateLimit(`rate:${clientIpFromHeaders(req.headers)}:${scope}`, limit, windowMs);
}

function checkRateLimit(key: string, max: number, windowMs: number): NextResponse | null | Promise<NextResponse | null> {
  // P046: When Redis is available, use a shared counter across all instances.
  if (getRedisClient()) {
    return applyRateLimitRedis(key, max, windowMs).then(({ limited, retryAfterSec }) => {
      if (!limited) return null;
      return apiError(
        ApiErrorCode.RATE_LIMITED,
        "Too many requests. Please try again later.",
        429,
        undefined,
        {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Limit": String(max),
          "X-RateLimit-Remaining": "0",
        }
      );
    });
  }

  // Fall back to in-memory Map (single-instance mode).
  return applyRateLimitInMemory(key, max, windowMs);
}

// ── Auth proxy handler ────────────────────────────────────────────────────────

export default auth(async (req) => {
  const pathname = req.nextUrl.pathname;

  if (isRateLimitedPath(pathname)) {
    const rateLimitResponse = await applyRateLimit(req);
    if (rateLimitResponse) return rateLimitResponse;
  }

  const isLoggedIn = !!req.auth;
  const isDashboard = pathname.startsWith("/dashboard");

  if (isDashboard && !isLoggedIn) {
    const loginUrl = new URL("/auth/signin", req.nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", req.nextUrl.href);
    return NextResponse.redirect(loginUrl);
  }

  // P056 – Generate a per-request nonce and forward it so layout.tsx can use it
  const nonce = randomBytes(16).toString("base64");
  const csp = buildCsp(nonce, {
    isDev: process.env.NODE_ENV !== "production",
    isHttps: process.env.NEXTAUTH_URL?.startsWith("https:") ?? false,
  });

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  // Next.js reads the nonce for its own scripts from this request header.
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
});

export const config = {
  matcher: [
    // All pages: everything except API routes, Next.js assets and files in public/ (which have an extension).
    "/((?!api/|_next/|ws$|.*\\.[^/]+$).*)",
    "/api/auth/register",
    "/api/auth/signin",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
    "/api/auth/callback/credentials",
    "/api/auth/2fa/enable",
    "/api/auth/2fa/verify",
    "/api/rooms/:roomId/unlock",
    "/api/rooms/:roomId/export",
  ],
};

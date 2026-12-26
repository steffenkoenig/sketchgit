/**
 * Cache-Control header helpers for API routes.
 *
 * P070 – Centralised caching policies so they are easy to update.
 *
 * Three tiers:
 * - `revalidatedHeaders(sha)` – SHA-addressed content: kept, but checked on each use.
 * - `mutableHeaders()`      – Latest-HEAD content; must not be cached.
 * - `shortLivedHeaders()`   – Slowly-changing public content.
 */

/**
 * Returns headers for content addressed by a commit SHA. It never changes, but who may see it does:
 * the browser keeps it and asks each time whether it may still be used (`ETag`); shared caches do
 * not store it.
 *
 * @param sha – the commit SHA used to address this content
 */
export function revalidatedHeaders(sha: string): Record<string, string> {
  return {
    "Cache-Control": "private, no-cache",
    ETag: `"${sha}"`,
  };
}

/**
 * Returns `Cache-Control: private, no-store` headers for responses that may
 * change at any time (latest HEAD, auth endpoints, etc.).
 * Browsers and CDNs must not cache beyond the current request.
 */
export function mutableHeaders(): Record<string, string> {
  return {
    "Cache-Control": "private, no-cache, no-store, must-revalidate",
  };
}

/**
 * Returns `Cache-Control: public, max-age, stale-while-revalidate` headers
 * for slowly-changing public content (OpenAPI spec, etc.).
 *
 * @param maxAgeSec – fresh lifetime in seconds (default: 3600 = 1 hour)
 * @param swrSec    – stale-while-revalidate window in seconds (default: 300 = 5 min)
 */
export function shortLivedHeaders(
  maxAgeSec = 3600,
  swrSec = 300,
): Record<string, string> {
  return {
    "Cache-Control": `public, max-age=${maxAgeSec}, stale-while-revalidate=${swrSec}`,
  };
}

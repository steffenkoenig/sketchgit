/**
 * P056 – Nonce-based Content Security Policy helper.
 *
 * Generates the CSP header value for a given per-request nonce.
 * Exported separately from proxy.ts so it can be unit-tested without
 * instantiating the Next.js middleware stack.
 */

/**
 * Build a nonce-based CSP header string.
 *
 * @param nonce   – Base64-encoded random value generated per request.
 * @param isDev   – Allows what the Next.js dev server needs: eval and unmarked styles.
 * @param isHttps – Adds `upgrade-insecure-requests`. Behind plain HTTP it would
 *                  make the browser load every script from an https URL that does not exist.
 * @returns CSP header value string (directives joined by '; ').
 */
export function buildCsp(nonce: string, { isDev = false, isHttps = false } = {}): string {
  return [
    "default-src 'self'",
    // P056: nonce replaces 'unsafe-inline' for script-src
    `script-src 'self' 'nonce-${nonce}'${isDev ? " 'unsafe-eval'" : ""}`,
    // P056: nonce-based restriction for <style> elements
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    // Allow inline style="" attributes (React inline styles, fabric.js canvas)
    // while keeping script-src nonce-only.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self'",
    // WebSocket connections
    "connect-src 'self' ws: wss:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ].join('; ');
}

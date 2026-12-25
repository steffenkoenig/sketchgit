/**
 * clientIp – the address requests are counted by in rate and connection limits.
 *
 * Clients can send any X-Forwarded-For value, and proxies append to it. Only
 * the entries added by our own proxies count, so they are read from the right.
 */

/** Set by server.ts on every request, replacing whatever the client sent. */
export const CLIENT_IP_HEADER = "x-sketchgit-client-ip";

const UNKNOWN = "unknown";

/** Number of proxies in front of the server: TRUST_PROXY is a number, or "true" for one. */
function trustedProxies(value: string | undefined): number {
  if (value === "true") return 1;
  return value && /^\d$/.test(value) ? Number(value) : 0;
}

/** For server.ts, which knows the connection. */
export function clientIpFromConnection(
  remoteAddress: string | undefined,
  forwardedFor: string | string[] | undefined,
  trustProxy: string | undefined = process.env.TRUST_PROXY,
): string {
  const entries = String(forwardedFor ?? "").split(",").map((entry) => entry.trim()).filter(Boolean);
  // With fewer entries than proxies the request came another way; the leftmost entry is the best known.
  const hops = Math.min(trustedProxies(trustProxy), entries.length);
  const address = hops > 0 ? entries[entries.length - hops] : remoteAddress;
  return (address ?? UNKNOWN).replace(/^::ffff:/, "");
}

/** For code that sees only the headers of a request. */
export function clientIpFromHeaders(headers: Headers): string {
  // server.ts does not run on Vercel. Vercel replaces X-Forwarded-For with the
  // address of the visitor: https://vercel.com/docs/headers/request-headers
  if (process.env.VERCEL === "1") return headers.get("x-forwarded-for")?.split(",")[0].trim() || UNKNOWN;
  return headers.get(CLIENT_IP_HEADER) ?? UNKNOWN;
}

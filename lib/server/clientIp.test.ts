import { afterEach, describe, expect, it, vi } from "vitest";
import { CLIENT_IP_HEADER, clientIpFromConnection, clientIpFromHeaders } from "./clientIp";

const [socket, visitor, spoofed, inner] = ["socket", "visitor", "spoofed", "inner-proxy"];

describe("clientIpFromConnection", () => {
  it.each([undefined, "", "false", "0", "yes"])("ignores the header with TRUST_PROXY=%s", (trust) => {
    expect(clientIpFromConnection(socket, spoofed, trust)).toBe(socket);
  });

  it("takes the entry the trusted proxy added, not the ones the client sent", () => {
    expect(clientIpFromConnection(socket, `${spoofed}, ${visitor}`, "true")).toBe(visitor);
    expect(clientIpFromConnection(socket, `${spoofed}, ${visitor}`, "1")).toBe(visitor);
    expect(clientIpFromConnection(socket, `${spoofed}, ${visitor}, ${inner}`, "2")).toBe(visitor);
  });

  it("copes with missing entries and mapped IPv4 addresses", () => {
    expect(clientIpFromConnection(socket, undefined, "true")).toBe(socket);
    expect(clientIpFromConnection(socket, visitor, "2")).toBe(visitor);
    expect(clientIpFromConnection("::ffff:10.0.0.1", undefined, undefined)).toBe("10.0.0.1");
    expect(clientIpFromConnection(undefined, undefined, undefined)).toBe("unknown");
  });
});

describe("clientIpFromHeaders", () => {
  afterEach(() => vi.unstubAllEnvs());
  const headers = new Headers({ "x-forwarded-for": visitor, [CLIENT_IP_HEADER]: socket });

  it("uses the header of server.ts when self-hosted", () => {
    vi.stubEnv("VERCEL", "");
    expect(clientIpFromHeaders(headers)).toBe(socket);
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": spoofed }))).toBe("unknown");
  });

  it("uses the header Vercel sets, and only that, on Vercel", () => {
    vi.stubEnv("VERCEL", "1");
    expect(clientIpFromHeaders(headers)).toBe(visitor);
    expect(clientIpFromHeaders(new Headers({ [CLIENT_IP_HEADER]: spoofed }))).toBe("unknown");
  });
});

import { describe, it, expect } from "vitest";
import { revalidatedHeaders, mutableHeaders, shortLivedHeaders } from "./cacheHeaders";

describe("revalidatedHeaders (P070)", () => {
  it("lets only the browser keep the content, and check it on each use", () => {
    const headers = revalidatedHeaders("abc123");
    expect(headers["Cache-Control"]).toBe("private, no-cache");
  });

  it("includes an ETag wrapping the sha in double quotes", () => {
    const headers = revalidatedHeaders("abc123");
    expect(headers.ETag).toBe('"abc123"');
  });
});

describe("mutableHeaders (P070)", () => {
  it("returns private no-store Cache-Control", () => {
    const headers = mutableHeaders();
    expect(headers["Cache-Control"]).toContain("private");
    expect(headers["Cache-Control"]).toContain("no-store");
  });

  it("does not include an ETag", () => {
    const headers = mutableHeaders();
    expect(headers).not.toHaveProperty("ETag");
  });
});

describe("shortLivedHeaders (P070)", () => {
  it("returns public max-age with defaults of 3600/300", () => {
    const headers = shortLivedHeaders();
    expect(headers["Cache-Control"]).toBe(
      "public, max-age=3600, stale-while-revalidate=300"
    );
  });

  it("accepts custom max-age and swr values", () => {
    const headers = shortLivedHeaders(60, 10);
    expect(headers["Cache-Control"]).toBe(
      "public, max-age=60, stale-while-revalidate=10"
    );
  });
});

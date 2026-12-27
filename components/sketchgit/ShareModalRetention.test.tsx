/// <reference types="vitest" />
// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShareModal } from "./ShareModal";

vi.mock("next-intl", () => {
  const t = (key: string, values?: { days?: number }) => (values ? `${key} ${values.days}` : key);
  return { useTranslations: () => t };
});

const open = (retentionDays: number | null) => {
  vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify(
    url.endsWith("/share-links") ? { links: [] } : { isPublic: true, isOwner: false, hasOwner: false, retentionDays },
  )))));
  render(<ShareModal isOpen onClose={() => {}} roomId="room" prefilledCommitSha={null} />);
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("ShareModal retention note", () => {
  it("says when the room is deleted, with the configured number", async () => {
    open(7);
    expect(await screen.findByText("modal.share.retention 7")).toBeTruthy();
  });

  it("says nothing where nothing is deleted", async () => {
    open(null);
    await screen.findByText("modal.share.publicRoomNote").catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText(/modal\.share\.retention/)).toBeNull();
  });
});

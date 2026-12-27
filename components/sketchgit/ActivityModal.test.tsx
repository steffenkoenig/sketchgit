/// <reference types="vitest" />
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";
import { ActivityModal } from "./ActivityModal";

const answer = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
const event = (id: string, eventType: string, payload: object = {}, actorName: string | null = "Ada") =>
  ({ id, eventType, actorName, payload, createdAt: "2026-01-02T03:04:05.000Z" });

function open(...answers: Response[]) {
  const request = vi.fn<(url: string) => Promise<Response>>();
  answers.forEach((one) => request.mockResolvedValueOnce(one));
  vi.stubGlobal("fetch", request);
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
      <ActivityModal roomId="room" onClose={() => {}} />
    </NextIntlClientProvider>,
  );
  return request;
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("ActivityModal", () => {
  it("says who did what, with the exact time", async () => {
    open(answer({
      events: [
        event("1", "COMMIT", { branch: "main", message: "First" }),
        event("2", "VISIBILITY_CHANGE", { isPublic: false }),
        event("3", "MEMBER_JOIN", { displayName: "Bert" }, null),
        event("4", "ROLE_CHANGE", { memberName: "Cleo", role: "VIEWER" }),
        event("5", "SOMETHING_NEW"),
      ],
      nextCursor: null,
    }));
    const entries = await screen.findAllByRole("listitem");
    expect(entries.map((one) => one.firstChild?.textContent)).toEqual([
      "Ada committed to main", "Ada made the room private", "Bert joined",
      "Ada changed the role of Cleo to VIEWER", "Ada changed something",
    ]);
    expect(entries[0]!.textContent).toContain("First");
    expect(entries[0]!.querySelector("time")?.title).toContain("Jan 2, 2026");
    expect(screen.queryByRole("button", { name: "Load older entries" })).toBeNull();
  });

  it("loads older entries after the oldest one", async () => {
    const request = open(
      answer({ events: [event("1", "MEMBER_JOIN")], nextCursor: "2026-01-02T03:04:05.000Z" }),
      answer({ events: [event("2", "MEMBER_LEAVE")], nextCursor: null }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Load older entries" }));
    await screen.findByText("Ada left");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(request.mock.calls[1]![0]).toContain("cursor=2026-01-02T03%3A04%3A05.000Z");
  });

  it.each([[200, { events: [], nextCursor: null }], [404, { code: "ROOM_NOT_FOUND" }]])(
    "says that nothing has happened (%i)", async (status, body) => {
      open(answer(body, status));
      expect(await screen.findByText("Nothing has happened here yet.")).toBeTruthy();
    });

  it("shows an error and tries again", async () => {
    open(answer({ code: "INTERNAL_ERROR" }, 500), answer({ events: [event("1", "MEMBER_JOIN")], nextCursor: null }));
    expect((await screen.findByRole("alert")).textContent).toBe(en.errors.INTERNAL_ERROR);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ada joined")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

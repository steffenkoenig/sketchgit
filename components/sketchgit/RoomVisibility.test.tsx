/// <reference types="vitest" />
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ACCESS_DENIED, ROOM_JOINED } from "@/lib/sketchgit/accessEvents";
import { AccessNotice } from "./AccessNotice";
import { RoomVisibility } from "./RoomVisibility";

vi.mock("next-intl", () => {
  const t = (key: string) => key;
  return { useTranslations: () => t };
});

const answer = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
const open = (...answers: Response[]) => {
  const request = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  answers.forEach((one) => request.mockResolvedValueOnce(one));
  vi.stubGlobal("fetch", request);
  render(<RoomVisibility roomId="room" isOpen />);
  return request;
};
const room = (fields: object = {}) => answer({ isPublic: true, hasOwner: true, isOwner: true, ...fields });

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("RoomVisibility", () => {
  it("lets the owner make the room private", async () => {
    const request = open(room(), answer({ id: "room", isPublic: false }), room({ isPublic: false }));
    const [everyone, onlyMembers] = await screen.findAllByRole("radio");
    expect((everyone as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(onlyMembers);
    fireEvent.click(screen.getByRole("button"));
    expect((await screen.findByRole("status")).textContent).toBe("saved.private");
    expect(request.mock.calls[1][1]).toMatchObject({ method: "PATCH", body: '{"isPublic":false}' });
  });

  it("says when saving fails", async () => {
    open(room(), answer({}, 500));
    fireEvent.click((await screen.findAllByRole("radio"))[1]);
    fireEvent.click(screen.getByRole("button"));
    expect((await screen.findByRole("alert")).textContent).toBe("failed");
  });

  it.each([
    ["noOwner", room({ hasOwner: false, isOwner: false })],
    ["ownerOnlyPublic", room({ isOwner: false })],
    ["ownerOnlyPrivate", room({ isOwner: false, isPublic: false })],
    ["missing", answer({}, 404)],
    ["failed", answer({}, 500)],
  ])("explains why the setting cannot be changed: %s", async (reason, response) => {
    open(response);
    expect(await screen.findByText(reason)).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
  });
});

describe("AccessNotice", () => {
  const tell = (name: string, reason?: string) =>
    act(() => { document.dispatchEvent(new CustomEvent(name, { detail: { reason } })); });

  it("offers to sign in when nobody is signed in, and goes when a room opens", () => {
    render(<AccessNotice />);
    expect(screen.queryByRole("alert")).toBeNull();
    tell(ACCESS_DENIED, "NOT_A_MEMBER");
    expect(screen.getByRole("alert").textContent).toBe("titletext");
    tell(ACCESS_DENIED, "PRIVATE_ROOM");
    expect(screen.getByRole("link").getAttribute("href")).toMatch(/^\/auth\/signin\?callbackUrl=/);
    tell(ROOM_JOINED);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

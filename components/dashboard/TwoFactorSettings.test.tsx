// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import en from "@/messages/en.json";
import { TwoFactorSettings } from "./TwoFactorSettings";

const fetchMock = vi.fn();
const respond = (status: number, body: object = {}) => new Response(JSON.stringify(body), { status });

function renderSettings(initialEnabled: boolean) {
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <TwoFactorSettings initialEnabled={initialEnabled} />
    </NextIntlClientProvider>,
  );
}

describe("TwoFactorSettings", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each([
    [false, "Enable 2FA", "Verify & Enable", "Disable 2FA"],
    [true, "Disable 2FA", "Verify & Disable", "Enable 2FA"],
  ])("changes the setting only after the code is confirmed (enabled: %s)", async (initial, start, confirm, after) => {
    fetchMock.mockResolvedValueOnce(respond(200, { codeSent: true })).mockResolvedValueOnce(respond(200));
    renderSettings(initial);

    await userEvent.click(screen.getByRole("button", { name: start }));
    expect(screen.getByRole("button", { name: start })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Enter the 6-digit code sent to your email"), "123456");
    await userEvent.click(screen.getByRole("button", { name: confirm }));

    expect(await screen.findByRole("button", { name: after })).toBeEnabled();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ code: "123456", enable: !initial });
  });

  it("keeps the setting and shows the reason when the code is wrong", async () => {
    fetchMock.mockResolvedValueOnce(respond(200, { codeSent: true })).mockResolvedValueOnce(respond(403));
    renderSettings(false);
    await userEvent.click(screen.getByRole("button", { name: "Enable 2FA" }));
    await userEvent.type(screen.getByLabelText("Enter the 6-digit code sent to your email"), "000000{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid or expired verification code.");
    expect(screen.getByRole("button", { name: "Enable 2FA" })).toBeInTheDocument();
  });

  it("tells a locked account to wait", async () => {
    fetchMock.mockResolvedValueOnce(respond(429));
    renderSettings(false);
    await userEvent.click(screen.getByRole("button", { name: "Enable 2FA" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts");
  });
});

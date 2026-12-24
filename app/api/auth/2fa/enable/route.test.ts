import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getTwoFactorStatus: vi.fn(),
  sendTwoFactorCode: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/db/userRepository", () => ({ getTwoFactorStatus: mocks.getTwoFactorStatus }));
vi.mock("@/lib/server/twoFactor", () => ({ sendTwoFactorCode: mocks.sendTwoFactorCode }));

import { POST } from "./route";

const post = (body: string) =>
  POST(new NextRequest("http://localhost:3000/api/auth/2fa/enable", { method: "POST", body }));

describe("POST /api/auth/2fa/enable", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: "usr_1", email: "test@example.com" } });
    mocks.getTwoFactorStatus.mockResolvedValue(false);
    mocks.sendTwoFactorCode.mockResolvedValue("sent");
  });

  it("returns 401 if unauthorized", async () => {
    mocks.auth.mockResolvedValue(null);
    expect((await post(JSON.stringify({ enable: true }))).status).toBe(401);
  });

  it("rejects malformed bodies", async () => {
    expect((await post("nope")).status).toBe(400);
    expect((await post(JSON.stringify({ enable: "yes" }))).status).toBe(422);
  });

  it.each([true, false])("sends a code to confirm the change to enable=%s", async (enable) => {
    mocks.getTwoFactorStatus.mockResolvedValue(!enable);
    const res = await post(JSON.stringify({ enable }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ codeSent: true });
    expect(mocks.sendTwoFactorCode).toHaveBeenCalledWith("test@example.com");
  });

  it("sends nothing when the setting already has the requested value", async () => {
    const res = await post(JSON.stringify({ enable: false }));
    expect(await res.json()).toMatchObject({ codeSent: false });
    expect(mocks.sendTwoFactorCode).not.toHaveBeenCalled();
  });

  it.each([
    ["locked", 429],
    ["failed", 500],
  ])("maps a %s code to %i", async (result, status) => {
    mocks.sendTwoFactorCode.mockResolvedValue(result);
    expect((await post(JSON.stringify({ enable: true }))).status).toBe(status);
  });
});

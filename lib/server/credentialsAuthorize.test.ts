import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ CredentialsSignin: class extends Error {} }));
const mocks = vi.hoisted(() => ({
  verifyCredentials: vi.fn(),
  verifyTwoFactorToken: vi.fn(),
  sendTwoFactorCode: vi.fn(),
}));
vi.mock("@/lib/db/userRepository", () => ({
  verifyCredentials: mocks.verifyCredentials,
  verifyTwoFactorToken: mocks.verifyTwoFactorToken,
}));
vi.mock("@/lib/server/twoFactor", () => ({ sendTwoFactorCode: mocks.sendTwoFactorCode }));

import { authorizeCredentials } from "./credentialsAuthorize";

const login = { email: "a@example.com", password: "correct horse" };
const user = { id: "usr_1", email: "a@example.com", name: "A", twoFactorEnabled: true };

describe("authorizeCredentials", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.verifyCredentials.mockResolvedValue(user);
    mocks.sendTwoFactorCode.mockResolvedValue("sent");
  });

  it("signs in without a code when 2FA is off", async () => {
    mocks.verifyCredentials.mockResolvedValue({ ...user, twoFactorEnabled: false });
    expect(await authorizeCredentials(login)).toEqual({ id: "usr_1", email: "a@example.com", name: "A" });
    expect(mocks.sendTwoFactorCode).not.toHaveBeenCalled();
  });

  it("returns null and sends no code when the password is wrong", async () => {
    mocks.verifyCredentials.mockResolvedValue(null);
    expect(await authorizeCredentials(login)).toBeNull();
    expect(mocks.sendTwoFactorCode).not.toHaveBeenCalled();
  });

  it.each([
    ["sent", "2FA_REQUIRED"],
    ["locked", "2FA_LOCKED"],
    ["failed", "2FA_EMAIL_FAILED"],
  ])("without a code: %s -> %s", async (sendResult, code) => {
    mocks.sendTwoFactorCode.mockResolvedValue(sendResult);
    await expect(authorizeCredentials(login)).rejects.toMatchObject({ code });
  });

  it("signs in with a valid code and rejects an invalid one", async () => {
    mocks.verifyTwoFactorToken.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await authorizeCredentials({ ...login, code: " 123456 " })).toMatchObject({ id: "usr_1" });
    expect(mocks.verifyTwoFactorToken).toHaveBeenCalledWith("a@example.com", "123456");
    await expect(authorizeCredentials({ ...login, code: "000000" })).rejects.toMatchObject({
      code: "INVALID_2FA_CODE",
    });
  });

  it.each([{ not: "" }, { contains: "1" }, ["123456"], 123456])(
    "never passes a non-string code (%j) on to the database",
    async (code) => {
      expect(await authorizeCredentials({ ...login, code })).toBeNull();
      expect(mocks.verifyTwoFactorToken).not.toHaveBeenCalled();
    },
  );
});

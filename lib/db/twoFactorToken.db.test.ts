/**
 * 2FA codes against a real PostgreSQL: the attempt limit and single use depend on how the
 * statements behave in the database, which a mocked Prisma client cannot show.
 * Runs in CI; locally set TEST_DATABASE_URL to a migrated database.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

describe.skipIf(!url)("2FA codes (database)", async () => {
  const { prisma } = await import("@/lib/db/prisma");
  const { createTwoFactorToken, verifyTwoFactorToken, deleteUser } = await import("./userRepository");
  const email = "two-factor-db-test@example.com";
  const wrong = (code: string) => (code === "100000" ? "100001" : "100000");
  const expireCode = () =>
    prisma.twoFactorToken.update({ where: { identifier: email }, data: { expires: new Date(Date.now() - 1000) } });

  async function newCode(): Promise<string> {
    const code = await createTwoFactorToken(email);
    if (!code) throw new Error("expected a code");
    return code;
  }

  beforeEach(async () => {
    await prisma.twoFactorToken.deleteMany({ where: { identifier: email } });
  });
  afterAll(async () => {
    await prisma.twoFactorToken.deleteMany({ where: { identifier: email } });
    await prisma.$disconnect();
  });

  it("accepts the code once", async () => {
    const code = await newCode();
    expect(await verifyTwoFactorToken(email, code)).toBe(true);
    expect(await verifyTwoFactorToken(email, code)).toBe(false);
  });

  it("accepts the code only once when it is submitted in parallel", async () => {
    const code = await newCode();
    const results = await Promise.all(Array.from({ length: 5 }, () => verifyTwoFactorToken(email, code)));
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("rejects a wrong, an expired and another account's code", async () => {
    const code = await newCode();
    expect(await verifyTwoFactorToken(email, wrong(code))).toBe(false);
    expect(await verifyTwoFactorToken("someone-else@example.com", code)).toBe(false);
    await expireCode();
    expect(await verifyTwoFactorToken(email, code)).toBe(false);
  });

  it("invalidates the previous code when a new one is requested", async () => {
    const first = await newCode();
    let second = await newCode();
    while (second === first) second = await newCode();
    expect(await verifyTwoFactorToken(email, first)).toBe(false);
    expect(await verifyTwoFactorToken(email, second)).toBe(true);
  });

  it("allows five guesses in total, also when a new code is requested in between", async () => {
    let code = await newCode();
    for (let i = 0; i < 3; i++) await verifyTwoFactorToken(email, wrong(code));
    code = await newCode();
    for (let i = 0; i < 2; i++) await verifyTwoFactorToken(email, wrong(code));

    expect(await verifyTwoFactorToken(email, code)).toBe(false);
    expect(await createTwoFactorToken(email)).toBeNull();

    await expireCode();
    expect(await verifyTwoFactorToken(email, await newCode())).toBe(true);
  });

  it("removes pending codes and reset tokens together with the account", async () => {
    const user = await prisma.user.create({ data: { email } });
    await newCode();
    await prisma.verificationToken.create({ data: { identifier: email, token: "db-test", expires: new Date() } });

    await deleteUser(user.id);

    expect(await prisma.twoFactorToken.count({ where: { identifier: email } })).toBe(0);
    expect(await prisma.verificationToken.count({ where: { identifier: email } })).toBe(0);
  });
});

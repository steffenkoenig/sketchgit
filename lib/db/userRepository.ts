/**
 * userRepository – server-side data access for users.
 *
 * P065 – Passwords are now stored as Argon2id hashes (OWASP recommendation).
 * Legacy bcrypt hashes (prefixed with "$2b$" or "$2a$") are detected on login
 * and transparently re-hashed with Argon2id — the user notices no difference.
 * New registrations and password resets use Argon2id exclusively.
 *
 * Argon2id parameters (OWASP / RFC 9106 §4 level 2):
 *   memoryCost: 65536 KiB (64 MB)  — GPU-resistant memory hardness
 *   timeCost:   3 iterations
 *   parallelism: 4 threads
 * Target latency: ~200–500 ms on commodity server hardware.
 */
import { randomBytes, randomInt } from "node:crypto";
import argon2 from "argon2";
import bcrypt from "bcryptjs";
// P088 – prismaRead routes to the read replica when configured; prismaWrite
// always targets the primary. See the per-function routing decisions below.
import { prismaRead, prismaWrite } from "@/lib/db/prisma";
import { decryptTokenSafe } from "@/lib/tokenEncryption";
// P093 – shared with room-password hashing (app/api/rooms/[roomId]/unlock)
// so both use identical, already-audited Argon2id parameters.
import { ARGON2_OPTIONS } from "@/lib/passwordHashing";

export interface CreateUserInput {
  email: string;
  password: string;
  name: string;
}

export interface PublicUser {
  id: string;
  email: string | null;
  name: string | null;
  image: string | null;
  twoFactorEnabled: boolean;
  createdAt: Date;
}

/**
 * Returns true when `hash` is a bcrypt hash (legacy format: "$2b$…" or "$2a$…").
 * Argon2id hashes always start with "$argon2id$".
 */
function isBcryptHash(hash: string): boolean {
  return hash.startsWith("$2b$") || hash.startsWith("$2a$");
}

/**
 * A pre-computed Argon2id hash of a fixed sentinel string.
 * Used in verifyCredentials() to ensure constant-time behaviour when the
 * supplied email address does not match any registered account: we always
 * run argon2.verify() regardless, so response time cannot reveal which
 * email addresses are registered (OWASP timing-attack defence).
 *
 * This is a valid Argon2id hash (not a stub), so argon2.verify() always
 * performs the full computation and throws no format errors.
 *
 * For regeneration instructions, see reports/proposals/done/P065_argon2id-password-hashing.md.
 */
const DUMMY_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$sTTaaZYNgt9fGz7VTRvAgw$39c+Zc1Yh+ICnABi9q4om7nlV/jS7GLlyMnwujwqn9s";

/**
 * Create a new user with an Argon2id-hashed password.
 * Throws if the email is already registered.
 */
export async function createUser(input: CreateUserInput): Promise<PublicUser> {
  const existing = await prismaWrite.user.findUnique({
    where: { email: input.email },
  });
  if (existing) {
    throw new Error("EMAIL_IN_USE");
  }

  const passwordHash = await argon2.hash(input.password, ARGON2_OPTIONS);

  const user = await prismaWrite.user.create({
    data: {
      email: input.email,
      name: input.name,
      passwordHash,
    },
    select: { id: true, email: true, name: true, image: true, twoFactorEnabled: true, createdAt: true },
  });

  return user;
}

/**
 * Verify credentials and return the user, or null if the credentials are invalid.
 *
 * P054 – constant-time defence: always run a hash comparison even when the email
 * is not registered, so response time cannot be used to enumerate accounts.
 *
 * P065 – supports both legacy bcrypt hashes (transparent migration) and
 * new Argon2id hashes.  On successful bcrypt login the password is silently
 * re-hashed with Argon2id ("re-hash on login" migration strategy).
 */
export async function verifyCredentials(
  email: string,
  password: string
): Promise<PublicUser | null> {
  // P088 – read-only lookup; timing-safe (P054), replication lag doesn't
  // matter here since a stale-miss just runs the constant-time dummy-hash
  // comparison and returns null, same as a genuinely unregistered email.
  const user = await prismaRead.user.findUnique({ where: { email } });

  // Constant-time guard: always run a verify, even for unknown emails.
  const hashToCompare = user?.passwordHash ?? DUMMY_HASH;

  let valid: boolean;
  if (isBcryptHash(hashToCompare)) {
    // Legacy path: bcrypt hash from before P065.
    valid = await bcrypt.compare(password, hashToCompare);
  } else {
    try {
      valid = await argon2.verify(hashToCompare, password);
    } catch {
      valid = false;
    }
  }

  if (!user || !user.passwordHash || !valid) return null;

  // P065 – transparent re-hash: if the stored hash is bcrypt, upgrade it to
  // Argon2id so subsequent logins use the stronger algorithm.  Runs in the
  // background; the login response is not delayed.  Errors are logged but do
  // not fail the login.
  if (isBcryptHash(user.passwordHash)) {
    void argon2.hash(password, ARGON2_OPTIONS)
      .then((newHash) =>
        prismaWrite.user.update({ where: { id: user.id }, data: { passwordHash: newHash } }),
      )
      .catch(() => {
        // Re-hash failure is non-fatal: the user can still log in with bcrypt
        // and will be upgraded on the next successful login.
      });
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    twoFactorEnabled: user.twoFactorEnabled,
    createdAt: user.createdAt,
  };
}

// ─── 2FA (Two-Factor Authentication) ──────────────────────────────────────────

const TWO_FACTOR_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes
/** Guesses allowed per pending code before 2FA is locked until the code expires. */
const TWO_FACTOR_MAX_ATTEMPTS = 5;

/**
 * Generate and persist a 6-digit 2FA token for `email`, replacing a pending one.
 *
 * Failed guesses carry over to the replacement: otherwise someone who knows the
 * password could request a fresh code after every few guesses and never run out.
 * Returns null while the guesses are used up; the lock ends when the code expires.
 */
export async function createTwoFactorToken(email: string): Promise<string | null> {
  const token = randomInt(100000, 1000000).toString(); // 6-digit CSPRNG token
  const now = new Date();
  const expires = new Date(now.getTime() + TWO_FACTOR_TOKEN_TTL_MS);

  const replaced = await prismaWrite.twoFactorToken.updateMany({
    where: { identifier: email, expires: { gt: now }, attempts: { lt: TWO_FACTOR_MAX_ATTEMPTS } },
    data: { token, expires },
  });
  if (replaced.count === 1) return token;

  const pending = await prismaWrite.twoFactorToken.findUnique({ where: { identifier: email } });
  if (pending && pending.expires > now) return null;

  await prismaWrite.twoFactorToken.upsert({
    where: { identifier: email },
    create: { identifier: email, token, expires },
    update: { token, expires, attempts: 0 },
  });
  return token;
}

/**
 * Verify a 2FA token for `email`. If valid, it is consumed (deleted).
 * Returns `true` if valid, `false` otherwise.
 *
 * The guess is counted before the code is compared, and consuming the code is a
 * single DELETE, so parallel requests can neither exceed the limit nor use a code twice.
 */
export async function verifyTwoFactorToken(email: string, token: string): Promise<boolean> {
  const counted = await prismaWrite.twoFactorToken.updateMany({
    where: {
      identifier: email,
      expires: { gt: new Date() },
      attempts: { lt: TWO_FACTOR_MAX_ATTEMPTS },
    },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count === 0) return false;

  const consumed = await prismaWrite.twoFactorToken.deleteMany({
    where: { identifier: email, token },
  });
  return consumed.count === 1;
}

/**
 * Enable or disable 2FA for a user.
 */
export async function setTwoFactorEnabled(userId: string, enabled: boolean): Promise<void> {
  await prismaWrite.user.update({
    where: { id: userId },
    data: { twoFactorEnabled: enabled },
  });
}

/**
 * Retrieve the current 2FA status for a user.
 */
export async function getTwoFactorStatus(userId: string): Promise<boolean> {
  const user = await prismaRead.user.findUnique({
    where: { id: userId },
    select: { twoFactorEnabled: true },
  });
  return !!user?.twoFactorEnabled;
}


// ─── P040: Password reset ──────────────────────────────────────────────────────

/** TTL for password-reset tokens: 24 hours. */
const RESET_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Generate and persist a password-reset token for `email`.
 * Returns the token string, or null when the email is not registered
 * (silent failure prevents email-enumeration attacks).
 * A second call for the same email replaces the previous token.
 */
export async function createPasswordResetToken(email: string): Promise<string | null> {
  const user = await prismaWrite.user.findUnique({ where: { email } });
  if (!user) return null; // silently fail – do not reveal whether email is registered

  const token = randomBytes(32).toString("hex"); // 64-char hex, 256 bits of entropy
  const expires = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  // Wrap delete+create in a single batch transaction so a crash
  // between the two operations cannot leave the user with no valid reset token.
  // This mirrors the pattern already used by resetPassword() in this file.
  await prismaWrite.$transaction([
    prismaWrite.verificationToken.deleteMany({ where: { identifier: email } }),
    prismaWrite.verificationToken.create({
      data: { identifier: email, token, expires },
    }),
  ]);

  return token;
}

/**
 * Consume a reset token and update the user's password with Argon2id.
 * Returns `true` on success, `false` when the token is invalid or expired.
 */
export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<boolean> {
  const record = await prismaWrite.verificationToken.findFirst({
    where: { token, expires: { gt: new Date() } },
  });
  if (!record) return false;

  const passwordHash = await argon2.hash(newPassword, ARGON2_OPTIONS);

  await prismaWrite.$transaction([
    prismaWrite.user.update({
      where: { email: record.identifier },
      data: { passwordHash },
    }),
    prismaWrite.verificationToken.deleteMany({
      where: { identifier: record.identifier },
    }),
  ]);

  return true;
}

/**
 * Returns true when the user identified by `userId` has a credentials password set.
 * Used to conditionally require password re-confirmation before destructive actions.
 * Returns false when the user is not found (fail-safe).
 */
export async function userHasPassword(userId: string): Promise<boolean> {
  const user = await prismaRead.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  return !!user?.passwordHash;
}

/**
 * Return the minimal user fields needed by the account-deletion flow.
 * Returns null when the user does not exist.
 */
export async function getUserForAccountDeletion(
  userId: string,
): Promise<{ id: string; email: string | null; passwordHash: string | null } | null> {
  return prismaRead.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, passwordHash: true },
  });
}

/**
 * GAP-014 – Returns the user's decrypted GitHub OAuth access token, or null
 * when the user never linked a GitHub account. Used by the account-deletion
 * flow to revoke the token with GitHub before the Account row is cascaded
 * away. Queries the plain (unextended) `prismaRead` client directly, so the
 * value read back is still encrypted-at-rest ciphertext — decrypted here via
 * decryptTokenSafe() rather than through
 * lib/server/encryptedAuthAdapter.ts's Prisma extension, which only wraps
 * the separate client instance passed to PrismaAdapter().
 */
export async function getGitHubAccountToken(userId: string): Promise<string | null> {
  const account = await prismaRead.account.findFirst({
    where: { userId, provider: "github" },
    select: { access_token: true },
  });
  return decryptTokenSafe(account?.access_token ?? null);
}

/**
 * Permanently delete a user by ID.
 * Cascade rules (defined in the Prisma schema) handle Account and
 * RoomMembership rows; Room.ownerId and Commit.authorId are set to null.
 * Pending reset and 2FA tokens hold the e-mail address without a foreign key,
 * so they are removed explicitly.
 */
export async function deleteUser(userId: string): Promise<void> {
  const { email } = await prismaWrite.user.delete({ where: { id: userId }, select: { email: true } });
  if (!email) return;
  await prismaWrite.verificationToken.deleteMany({ where: { identifier: email } });
  await prismaWrite.twoFactorToken.deleteMany({ where: { identifier: email } });
}

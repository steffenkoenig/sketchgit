/**
 * Tests for lib/server/shareLinkTokens.ts (P091)
 */
import { describe, it, expect, beforeAll } from 'vitest';
import {
  generateShareLinkToken,
  signShareLinkToken,
  verifyShareLinkSignature,
  addShareLink,
  shareLinkIds,
  mapPermissionToRole,
  roleOfGuest,
} from './shareLinkTokens';

beforeAll(() => {
  process.env.AUTH_SECRET = 'test-auth-secret-that-is-at-least-32-chars';
});

// ─── generateShareLinkToken ───────────────────────────────────────────────────

describe('generateShareLinkToken', () => {
  it('returns a 64-character hex string', () => {
    const token = generateShareLinkToken();
    expect(token).toHaveLength(64);
    expect(token).toMatch(/^[0-9a-f]+$/);
  });

  it('generates a unique token each time', () => {
    expect(generateShareLinkToken()).not.toBe(generateShareLinkToken());
  });
});

// ─── signShareLinkToken / verifyShareLinkSignature ────────────────────────────

describe('verifyShareLinkSignature', () => {
  const token = 'a'.repeat(64);
  const roomId = 'room-abc123';
  const scope = 'ROOM';
  const expiresAt = Date.now() + 3_600_000;

  it('returns true for a valid signature', () => {
    const sig = signShareLinkToken(token, roomId, scope, expiresAt);
    expect(verifyShareLinkSignature(token, roomId, scope, expiresAt, sig)).toBe(true);
  });

  it('returns true for a null (no-expiry) expiresAt', () => {
    const sig = signShareLinkToken(token, roomId, scope, null);
    expect(verifyShareLinkSignature(token, roomId, scope, null, sig)).toBe(true);
  });

  it('returns false for a tampered token', () => {
    const sig = signShareLinkToken(token, roomId, scope, expiresAt);
    const bad = 'b'.repeat(64);
    expect(verifyShareLinkSignature(bad, roomId, scope, expiresAt, sig)).toBe(false);
  });

  it('returns false for a tampered roomId', () => {
    const sig = signShareLinkToken(token, roomId, scope, expiresAt);
    expect(verifyShareLinkSignature(token, 'room-other', scope, expiresAt, sig)).toBe(false);
  });

  it('returns false for a tampered scope', () => {
    const sig = signShareLinkToken(token, roomId, scope, expiresAt);
    expect(verifyShareLinkSignature(token, roomId, 'BRANCH', expiresAt, sig)).toBe(false);
  });

  it('returns false for a tampered expiresAt', () => {
    const sig = signShareLinkToken(token, roomId, scope, expiresAt);
    expect(verifyShareLinkSignature(token, roomId, scope, expiresAt + 1, sig)).toBe(false);
  });

  it('returns false for an empty signature', () => {
    expect(verifyShareLinkSignature(token, roomId, scope, expiresAt, '')).toBe(false);
  });

  it('returns false for an invalid hex signature of the same length causing buffer mismatch', () => {
    // 64 characters of non-hex valid character 'z'
    const invalidHexSig = 'z'.repeat(64);
    expect(verifyShareLinkSignature(token, roomId, scope, expiresAt, invalidHexSig)).toBe(false);
  });
});

// ─── signScopeCookie / verifyScopeCookie ──────────────────────────────────────

describe('share cookie', () => {
  it('remembers the opened links, the latest first and each once', () => {
    const cookie = ['one', 'two', 'one'].reduce<string | undefined>(addShareLink, undefined);
    expect(shareLinkIds(cookie)).toEqual(['one', 'two']);
  });

  it('forgets the oldest links when there are many', () => {
    const cookie = Array.from({ length: 25 }, (_, index) => `link-${index}`).reduce<string | undefined>(addShareLink, undefined);
    expect(shareLinkIds(cookie)).toHaveLength(20);
    expect(shareLinkIds(cookie)[0]).toBe('link-24');
  });

  it('accepts only values it has signed', () => {
    const [json, signature] = addShareLink(undefined, 'one').split('.');
    const other = Buffer.from(JSON.stringify(['two'])).toString('base64url');
    for (const value of [undefined, '', 'x', `${json}.`, `${json}.zz`, `${other}.${signature}`, `${json}.${signature}00`]) {
      expect(shareLinkIds(value)).toEqual([]);
    }
  });
});

describe('roleOfGuest', () => {
  it('never makes a guest an owner', () => {
    expect((['ADMIN', 'BRANCH_CREATE', 'WRITE', 'VIEW'] as const).map(roleOfGuest)).toEqual(['EDITOR', 'EDITOR', 'COMMITTER', 'VIEWER']);
  });
});

describe('mapPermissionToRole', () => {
  it('maps ADMIN to OWNER', () => {
    expect(mapPermissionToRole('ADMIN')).toBe('OWNER');
  });
  it('maps BRANCH_CREATE to EDITOR', () => {
    expect(mapPermissionToRole('BRANCH_CREATE')).toBe('EDITOR');
  });
  it('maps WRITE to COMMITTER', () => {
    expect(mapPermissionToRole('WRITE')).toBe('COMMITTER');
  });
  it('maps VIEW to VIEWER', () => {
    expect(mapPermissionToRole('VIEW')).toBe('VIEWER');
  });
});

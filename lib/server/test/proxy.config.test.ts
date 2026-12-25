import { expect, test, describe, vi } from 'vitest';

// Mock NextRequest and NextResponse to prevent next/server import error
vi.mock('next/server', () => {
  return {
    NextRequest: class {},
    NextResponse: {
      json: vi.fn(),
      next: vi.fn(),
      redirect: vi.fn(),
    },
  };
});

// Mock auth
vi.mock('@/lib/auth', () => ({
  auth: vi.fn((fn) => fn),
}));

// Mock redis
vi.mock('@/lib/redis', () => ({
  getRedisClient: vi.fn(() => null),
  resetRedisClient: vi.fn(),
}));

import { unstable_doesMiddlewareMatch as doesProxyMatch } from 'next/experimental/testing/server';
import { config } from '../../../proxy';

describe('Proxy Config', () => {
  test.each([
    // Pages, for the Content-Security-Policy
    '/', '/dashboard', '/dashboard/rooms', '/auth/signin', '/auth/register', '/security-policy', '/unknown',
    // Rate-limited endpoints
    '/api/auth/register',
    '/api/auth/signin',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    // 2FA: credentials sign-in and the 2FA endpoints are rate-limited too
    '/api/auth/callback/credentials',
    '/api/auth/2fa/enable',
    '/api/auth/2fa/verify',
    // P093 – room-unlock rate limiting
    '/api/rooms/some-room/unlock',
    '/api/rooms/some-room/export',
  ])('runs for %s', (url) => {
    expect(doesProxyMatch({ config, url })).toBe(true);
  });

  test.each(['/ws', '/_next/static/chunk.js', '/favicon.ico', '/api/health', '/api/rooms/some-room/commits'])(
    'does not run for %s',
    (url) => {
      expect(doesProxyMatch({ config, url })).toBe(false);
    },
  );
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import proxyMiddleware from './proxy';
import { NextRequest, NextResponse } from 'next/server';
import { getRedisClient } from '@/lib/redis';

// Mock dependencies
vi.mock('@/lib/auth', () => ({
  auth: vi.fn((handler) => handler),
}));

vi.mock('next/server', () => {
  return {
    NextRequest: vi.fn(),
    NextResponse: {
      next: vi.fn(() => ({
        headers: new Headers(),
      })),
      redirect: vi.fn(),
      json: vi.fn((body, options) => ({ body, options })),
    },
  };
});

vi.mock('@/lib/redis', () => ({
  getRedisClient: vi.fn(),
}));

vi.mock('@/lib/server/csp', () => ({
  buildCsp: vi.fn(() => 'csp-header'),
}));

vi.mock('node:crypto', () => ({
  randomBytes: vi.fn(() => ({
    toString: vi.fn(() => 'mocked-nonce'),
  })),
}));

describe('proxy.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.DISABLE_RATE_LIMIT = "false";
  });

  // Basic mock request
  const createMockReq = (pathname = '/api/auth/signin', ip = '127.0.0.1') => {
    return {
      nextUrl: {
        pathname,
        origin: 'http://localhost:3000',
        href: 'http://localhost:3000' + pathname,
      },
      headers: new Headers({
        'x-sketchgit-client-ip': ip,
      }),
    } as unknown as NextRequest;
  };

  describe('Rate Limiting (BUG-017)', () => {
    it('returns RATE_LIMITED apiError payload on 429', async () => {
      // Create a mock request to a rate-limited path
      const req = {
        ip: '127.0.0.1',
        nextUrl: { pathname: '/api/auth/register' },
        headers: new Headers({
          'x-forwarded-for': '127.0.0.1',
        }),
      } as unknown as NextRequest;

      // Force it to use in-memory and exceed max
      for (let i = 0; i < 15; i++) {
        await proxyMiddleware(req, {} as any);
      }

      const response = await proxyMiddleware(req, {} as any) as any;
      expect(response).toBeDefined();
      expect(response.options.status).toBe(429);
      expect(response.body).toEqual(expect.objectContaining({
        code: 'RATE_LIMITED',
        message: expect.any(String),
      }));
    });
  });

  describe('Rate limiting of the 2FA code guesses', () => {
    it.each([
      '/api/auth/callback/credentials',
      '/api/auth/2fa/verify',
      '/api/auth/2fa/enable',
    ])('limits %s per client', async (pathname) => {
      const req = createMockReq(pathname, '10.9.8.7');
      let response: any;
      for (let i = 0; i < 15; i++) {
        response = await proxyMiddleware(req, {} as any);
      }
      expect(response.options.status).toBe(429);
    });
  });

  describe('Rate limiting per client', () => {
    const status = async (req: NextRequest) => ((await proxyMiddleware(req, {} as any)) as any).options?.status;

    it('does not make visitors share a limit', async () => {
      for (let i = 0; i < 15; i++) await status(createMockReq('/api/auth/signin', 'first'));
      expect(await status(createMockReq('/api/auth/signin', 'first'))).toBe(429);
      expect(await status(createMockReq('/api/auth/signin', 'second'))).toBeUndefined();
    });

    it('limits exports across rooms, at a higher rate', async () => {
      const results = [];
      for (let i = 0; i < 31; i++) results.push(await status(createMockReq(`/api/rooms/room-${i}/export`, 'exporter')));
      expect(results.slice(0, 30)).toEqual(Array(30).fill(undefined));
      expect(results[30]).toBe(429);
    });
  });

  describe('Rate Limiting Error Paths (fail-open)', () => {
    it('should fail-open and return next() when redis.eval throws an exception', async () => {
      vi.mocked(getRedisClient).mockReturnValue({
        eval: vi.fn().mockRejectedValue(new Error('Redis EVAL error')),
        ttl: vi.fn().mockResolvedValue(55),
      } as any);

      const req = createMockReq();
      const response = await proxyMiddleware(req, {} as any);

      // Expected to allow traffic since it should fail-open
      expect(response).toBeDefined();
      expect(vi.mocked(NextResponse.next)).toHaveBeenCalled();
    });

    it('should fail-open and return next() when redis.ttl throws an exception', async () => {
      // Simulate a scenario where eval succeeds but ttl throws
      vi.mocked(getRedisClient).mockReturnValue({
        eval: vi.fn().mockResolvedValue(100), // Exceeds max (10)
        ttl: vi.fn().mockRejectedValue(new Error('Redis TTL error')),
      } as any);

      const req = createMockReq();
      const response = await proxyMiddleware(req, {} as any);

      // Expected to allow traffic since it should fail-open
      expect(response).toBeDefined();
      expect(vi.mocked(NextResponse.next)).toHaveBeenCalled();
    });
  });
});

  describe('Unauthenticated access and Bypasses', () => {
    it('bypasses rate limiting when DISABLE_RATE_LIMIT is set to true', async () => {
      process.env.DISABLE_RATE_LIMIT = "true";
      const req = {
        ip: '127.0.0.1',
        nextUrl: { pathname: '/api/auth/register' },
        headers: new Headers({
          'x-forwarded-for': '127.0.0.1',
        }),
      } as unknown as NextRequest;

      // Force it to use in-memory and exceed max normally
      for (let i = 0; i < 15; i++) {
        await proxyMiddleware(req, {} as any);
      }

      const response = await proxyMiddleware(req, {} as any) as any;
      // It should not be blocked by rate limit, hence it returns NextResponse.next() output
      expect(response).toBeDefined();
      expect(vi.mocked(NextResponse.next)).toHaveBeenCalled();
    });

    it('redirects to signin for unauthenticated /dashboard access', async () => {
      const req = {
        auth: null, // unauthenticated
        nextUrl: {
          pathname: '/dashboard',
          origin: 'http://localhost:3000',
          href: 'http://localhost:3000/dashboard'
        },
        headers: new Headers(),
      } as unknown as NextRequest;

      await proxyMiddleware(req, {} as any);

      // Verify redirect
      expect(vi.mocked(NextResponse.redirect)).toHaveBeenCalled();
      const mockCallArgs = vi.mocked(NextResponse.redirect).mock.calls[0][0] as URL;
      expect(mockCallArgs.pathname).toBe('/auth/signin');
      expect(mockCallArgs.searchParams.get('callbackUrl')).toBe('http://localhost:3000/dashboard');
    });
  });

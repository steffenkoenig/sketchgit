/**
 * Tests for P056 – nonce-based CSP helper.
 */
import { describe, it, expect } from 'vitest';
import { buildCsp } from './csp';

describe('buildCsp()', () => {
  it('includes nonce in script-src', () => {
    const csp = buildCsp('abc123nonce==');
    expect(csp).toContain("script-src 'self' 'nonce-abc123nonce=='");
  });

  it('includes nonce in style-src', () => {
    const csp = buildCsp('abc123nonce==');
    expect(csp).toContain("style-src 'self' 'nonce-abc123nonce=='");
  });

  it('does NOT include unsafe-inline in script-src', () => {
    const csp = buildCsp('testnonce');
    // script-src must never use unsafe-inline; nonce covers <style> elements.
    // style-src-attr allows inline style="" attributes intentionally.
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain("style-src-attr 'unsafe-inline'");
  });

  it('includes default-src self', () => {
    const csp = buildCsp('n');
    expect(csp).toContain("default-src 'self'");
  });

  it('includes connect-src for WebSocket', () => {
    const csp = buildCsp('n');
    expect(csp).toContain("connect-src 'self' ws: wss:");
  });

  it('does NOT add upgrade-insecure-requests over plain HTTP', () => {
    const csp = buildCsp('n');
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it('adds upgrade-insecure-requests over HTTPS', () => {
    const csp = buildCsp('n', { isHttps: true });
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('allows eval only for the dev server', () => {
    expect(buildCsp('n')).not.toContain('unsafe-eval');
    expect(buildCsp('n', { isDev: true })).toContain("'unsafe-eval'");
  });

  it('uses different nonces for different requests (property test)', () => {
    const csp1 = buildCsp('nonce1');
    const csp2 = buildCsp('nonce2');
    expect(csp1).not.toBe(csp2);
    expect(csp1).toContain('nonce-nonce1');
    expect(csp2).toContain('nonce-nonce2');
  });
});

import { describe, it, expect } from 'bun:test';
import { NextRequest } from 'next/server';
import { isPublicRoute, proxy } from '../proxy';

describe('isPublicRoute', () => {
  it('allows the getting started page for guests', () => {
    expect(isPublicRoute('/getting-started')).toBe(true);
  });

  it('keeps dashboard routes protected', () => {
    expect(isPublicRoute('/boards')).toBe(false);
  });
});

describe('proxy canonical-host redirect', () => {
  it('redirects apex getanban.com to www.getanban.com with 308', () => {
    const request = new NextRequest('https://getanban.com/about?utm=1', {
      headers: { host: 'getanban.com' },
    });
    const res = proxy(request);
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe('https://www.getanban.com/about?utm=1');
  });

  it('does not redirect the canonical www host', () => {
    const request = new NextRequest('https://www.getanban.com/about');
    const res = proxy(request);
    expect(res.headers.get('location')).toBeNull();
  });
});

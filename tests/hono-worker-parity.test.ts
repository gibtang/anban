import { describe, expect, it } from 'bun:test';
import app from '../.hono/worker.js';

const assets = { fetch: async () => new Response('asset') };
const request = (path: string) => app.fetch(
  new Request(`https://example.test${path}`, { headers: { accept: 'text/html' } }),
  { ASSETS: assets },
);

describe('Hono baseline route parity', () => {
  const publicPages = [
    ['/', 'Kanban Boards for'],
    ['/login', 'Sign in to your account'],
    ['/signup', 'Create your account'],
    ['/about', 'Pronunciation'],
    ['/privacy', 'Privacy Policy'],
    ['/terms', 'Terms of Service'],
    ['/getting-started', 'See how Anban works'],
    ['/join/test-token', 'Join an Anban account'],
    ['/approve/0123456789abcdef01234567', '<html'],
    ['/delete-account', 'Delete Your'],
  ] as const;

  for (const [path, marker] of publicPages) {
    it(`renders ${path} as public HTML`, async () => {
      const response = await request(path);
      const html = await response.text();
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/html');
      expect(html).toContain(marker);
    });
  }

  const protectedPages = [
    '/agents',
    '/agents/0123456789abcdef01234567',
    '/boards',
    '/dashboard',
    '/feed',
    '/settings',
    '/health',
  ];

  for (const path of protectedPages) {
    it(`preserves the guest redirect for ${path}`, async () => {
      const response = await request(path);
      expect(response.status).toBe(307);
      // Baseline OpenNext emits relative same-origin Location headers
      // (probed on prod before cutover): /login?next=<path>.
      expect(response.headers.get('location')).toBe(`/login?next=${encodeURIComponent(path)}`);
    });
  }

  it('selects the static archived-board route ahead of the dynamic board route', async () => {
    const response = await app.fetch(new Request('https://example.test/boards/archived', {
      headers: { accept: 'text/html', cookie: 'firebase-auth-token=present' },
    }), { ASSETS: assets });
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html).toContain('Archived Boards');
  });

  it('renders the dynamic board detail page for an authenticated session', async () => {
    const response = await app.fetch(new Request('https://example.test/boards/0123456789abcdef01234567', {
      headers: { accept: 'text/html', cookie: 'firebase-auth-token=present' },
    }), { ASSETS: assets });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
  });

  const publicApiErrors = [
    ['GET', '/api/board-access/board', undefined, 'shareToken is required'],
    ['GET', '/api/board-access/join-info', undefined, 'shareToken query parameter is required'],
    ['POST', '/api/board-access/request', '{}', 'shareToken is required'],
    ['PUT', '/api/board-access/0123456789abcdef01234567', '{}', 'action must be \"approve\" or \"deny\"'],
  ] as const;

  for (const [method, path, body, error] of publicApiErrors) {
    it(`preserves the public validation response for ${method} ${path}`, async () => {
      const response = await app.fetch(new Request(`https://example.test${path}`, {
        method,
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        body,
      }), { ASSETS: assets });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error });
    });
  }

  it('sets the baseline Firebase auth cookie from a JSON token', async () => {
    const response = await app.fetch(new Request('https://example.test/api/auth/set-cookie', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idToken: 'test-id-token' }),
    }), { ASSETS: assets });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(response.headers.get('set-cookie')).toContain('firebase-auth-token=test-id-token');
  });

  it('serves runtime Firebase client config as JSON', async () => {
    const keys = ['FIREBASE_API_KEY', 'FIREBASE_AUTH_DOMAIN', 'FIREBASE_PROJECT_ID'] as const;
    const original = keys.map((key) => process.env[key]);
    process.env.FIREBASE_API_KEY = 'test-api-key';
    process.env.FIREBASE_AUTH_DOMAIN = 'test.firebaseapp.com';
    process.env.FIREBASE_PROJECT_ID = 'test-project';
    try {
      const response = await app.fetch(new Request('https://example.test/api/firebase-config'), { ASSETS: assets });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        apiKey: 'test-api-key',
        authDomain: 'test.firebaseapp.com',
        projectId: 'test-project',
      });
    } finally {
      keys.forEach((key, index) => {
        if (original[index] === undefined) delete process.env[key];
        else process.env[key] = original[index];
      });
    }
  });

  it('returns the GitHub star response shape', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => Response.json({ stargazers_count: 37 })) as typeof fetch;
    try {
      const response = await app.fetch(new Request('https://example.test/api/github/stars'), { ASSETS: assets });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ stars: 37 });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  const protectedApis = [
    ['GET', '/api/activities'],
    ['GET', '/api/activities/feed'],
    ['GET', '/api/agent/agents'],
    ['GET', '/api/agent/board'],
    ['GET', '/api/agent/boards'],
    ['PUT', '/api/agent/boards/0123456789abcdef01234567'],
    ['POST', '/api/agent/boards/create'],
    ['GET', '/api/agent/cards'],
    ['POST', '/api/agent/cards'],
    ['PUT', '/api/agent/cards/0123456789abcdef01234567'],
    ['PUT', '/api/agent/cards/0123456789abcdef01234567/assign'],
    ['GET', '/api/agent/cards/0123456789abcdef01234567/comments'],
    ['POST', '/api/agent/cards/0123456789abcdef01234567/comments'],
    ['DELETE', '/api/agent/cards/0123456789abcdef01234567/delete'],
    ['PUT', '/api/agent/cards/0123456789abcdef01234567/move-board'],
    ['GET', '/api/agent/profile'],
    ['PATCH', '/api/agent/profile'],
    ['GET', '/api/agents'],
    ['POST', '/api/agents'],
    ['GET', '/api/agents/all'],
    ['PATCH', '/api/agents/all'],
    ['DELETE', '/api/agents/all'],
    ['GET', '/api/agents/0123456789abcdef01234567'],
    ['PUT', '/api/agents/0123456789abcdef01234567'],
    ['DELETE', '/api/agents/0123456789abcdef01234567'],
    ['GET', '/api/agents/0123456789abcdef01234567/cards'],
    ['POST', '/api/agents/0123456789abcdef01234567/chat'],
    ['POST', '/api/agents/0123456789abcdef01234567/health'],
    ['POST', '/api/ai/generate-title'],
    ['GET', '/api/boards'],
    ['POST', '/api/boards'],
    ['GET', '/api/boards/0123456789abcdef01234567'],
    ['PUT', '/api/boards/0123456789abcdef01234567'],
    ['DELETE', '/api/boards/0123456789abcdef01234567'],
    ['GET', '/api/cards'],
    ['POST', '/api/cards'],
    ['GET', '/api/cards/archived'],
    ['GET', '/api/cards/0123456789abcdef01234567/comments'],
    ['POST', '/api/cards/0123456789abcdef01234567/comments'],
    ['PUT', '/api/cards/0123456789abcdef01234567'],
    ['DELETE', '/api/cards/0123456789abcdef01234567'],
    ['GET', '/api/events?boardId=0123456789abcdef01234567'],
    ['GET', '/api/settings'],
    ['PUT', '/api/settings'],
    ['POST', '/api/settings/test-connection'],
    ['POST', '/api/user/share'],
    ['DELETE', '/api/user/share'],
    ['GET', '/card/0123456789abcdef01234567'],
  ] as const;

  for (const [method, path] of protectedApis) {
    it(`returns the baseline JSON auth error for ${method} ${path}`, async () => {
      const hasBody = method === 'POST' || method === 'PUT' || method === 'PATCH';
      const response = await app.fetch(
        new Request(`https://example.test${path}`, {
          method,
          headers: hasBody ? { 'content-type': 'application/json' } : {},
          body: hasBody ? '{}' : undefined,
        }),
        { ASSETS: assets },
      );
      const body = await response.json() as { error?: unknown };
      expect(response.status).toBe(401);
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(typeof body.error).toBe('string');
    });
  }
});

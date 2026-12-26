import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { MongoClient, ObjectId, type Db } from 'mongodb';
import app, { setFirebaseTokenVerifierForTests } from '../.hono/worker.js';

const databaseUrl = process.env.ANBAN_HONO_TEST_DATABASE_URL;
const parsedDatabaseUrl = databaseUrl ? new URL(databaseUrl) : null;
const safeLocalFixture = parsedDatabaseUrl !== null
  && ['127.0.0.1', 'localhost', '::1'].includes(parsedDatabaseUrl.hostname)
  && parsedDatabaseUrl.pathname === '/anban_hono_test';
const assets = { fetch: async () => new Response('asset') };
const fixtureUserId = new ObjectId('64b000000000000000000001');
const fixtureBoardId = new ObjectId('64b000000000000000000002');
const fixtureColumnId = new ObjectId('64b000000000000000000003');
const fixtureCardId = new ObjectId('64b000000000000000000004');
const fixtureAgentId = new ObjectId('64b000000000000000000005');
const fixtureAgentConfigId = new ObjectId('64b000000000000000000008');
const fixtureOpenClawConnectionId = new ObjectId('64b000000000000000000009');
const fixtureToken = 'fixture-id-token';
const agentToken = '__pending__fixture-agent-token';
let client: MongoClient | undefined;
let database: Db | undefined;
let originalEnv: Record<string, string | undefined> = {};

const apiRequest = (path: string, method = 'GET', options: { cookie?: string; bearer?: string; body?: unknown } = {}) => {
  const headers = new Headers();
  if (options.cookie) headers.set('cookie', options.cookie);
  if (options.bearer) headers.set('authorization', `Bearer ${options.bearer}`);
  if (options.body !== undefined) headers.set('content-type', 'application/json');
  return app.fetch(new Request(`https://example.test${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }), { ASSETS: assets });
};

describe.skipIf(!safeLocalFixture)('Hono DB-backed parity with isolated Mongo fixtures', () => {
  beforeAll(async () => {
    if (!databaseUrl || !parsedDatabaseUrl) throw new Error('Local fixture DB URL is required.');
    originalEnv = {
      DATABASE_URL: process.env.DATABASE_URL,
      NODE_ENV: process.env.NODE_ENV,
      DISABLE_AUTH: process.env.DISABLE_AUTH,
    };
    process.env.DATABASE_URL = databaseUrl;
    process.env.NODE_ENV = 'test';
    delete process.env.DISABLE_AUTH;
    client = new MongoClient(databaseUrl);
    await client.connect();
    database = client.db();
    await database.dropDatabase();
    await database.collection('User').insertOne({
      _id: fixtureUserId,
      firebaseUid: 'fixture-user',
      email: 'fixture@example.test',
      shareToken: null,
      onboardingCompleted: true,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    await database.collection('Board').insertOne({
      _id: fixtureBoardId,
      name: 'Fixture Kanban Board',
      description: 'Seeded parity board',
      ownerId: fixtureUserId,
      favorited: false,
      archived: false,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    await database.collection('Column').insertOne({
      _id: fixtureColumnId,
      name: 'Fixture To Do',
      position: 0,
      boardId: fixtureBoardId,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    await database.collection('Card').insertOne({
      _id: fixtureCardId,
      title: 'Fixture Card',
      description: 'Read-only seed card',
      position: 0,
      columnId: fixtureColumnId,
      boardId: fixtureBoardId,
      tags: [],
      agentId: fixtureAgentConfigId,
      blocked: null,
      archived: false,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    await database.collection('Agent').insertMany([
      {
        _id: fixtureAgentId,
        name: 'Fixture Agent',
        token: agentToken,
        ownerId: fixtureUserId,
        approvalToken: 'fixture-pending-approval',
        approvalExpiresAt: new Date(Date.now() + 60_000),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
      {
        _id: new ObjectId('64b000000000000000000006'),
        name: 'Approved Fixture Agent',
        token: 'fixture-approved-agent-token',
        ownerId: fixtureUserId,
        approvalToken: 'fixture-approved-approval',
        approvalExpiresAt: new Date(Date.now() + 60_000),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
      {
        _id: new ObjectId('64b000000000000000000007'),
        name: 'Expired Fixture Agent',
        token: '__pending__expired',
        ownerId: fixtureUserId,
        approvalToken: 'fixture-expired-approval',
        approvalExpiresAt: new Date(Date.now() - 60_000),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);
    await database.collection('AgentConfig').insertOne({
      _id: fixtureAgentConfigId,
      name: 'Fixture Chat Agent',
      openClawId: 'fixture-openclaw-agent',
      description: null,
      model: null,
      enabled: true,
      ownerId: fixtureUserId,
    });
    await database.collection('OpenClawConnection').insertOne({
      _id: fixtureOpenClawConnectionId,
      gatewayUrl: 'https://openclaw.fixture',
      apiKey: null,
      enabled: true,
      boardId: fixtureBoardId,
    });
    setFirebaseTokenVerifierForTests(async (token) => {
      if (token !== fixtureToken) throw new Error('Invalid fixture token');
      return { uid: 'fixture-user', email: 'fixture@example.test' };
    });
  });

  afterAll(async () => {
    setFirebaseTokenVerifierForTests(undefined);
    if (database) await database.dropDatabase();
    await client?.close();
    const runtimeMongo = (globalThis as typeof globalThis & { mongoClient?: MongoClient }).mongoClient;
    await runtimeMongo?.close();
    delete (globalThis as typeof globalThis & { mongoClient?: MongoClient }).mongoClient;
    if (originalEnv.DATABASE_URL === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalEnv.DATABASE_URL;
    if (originalEnv.NODE_ENV === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv.NODE_ENV;
    if (originalEnv.DISABLE_AUTH === undefined) delete process.env.DISABLE_AUTH;
    else process.env.DISABLE_AUTH = originalEnv.DISABLE_AUTH;
  });

  it('renders a DB-backed board preview with the seeded board name', async () => {
    const response = await app.fetch(new Request(`https://example.test/boards/${fixtureBoardId}`), { ASSETS: assets });
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(html).toContain('Fixture Kanban Board — Anban');
    expect(html).toContain(encodeURIComponent(`/boards/${fixtureBoardId}`));
  });

  it('reads the board with nested columns and cards using fixture Firebase identity', async () => {
    const response = await apiRequest(`/api/boards/${fixtureBoardId}`, 'GET', { cookie: `firebase-auth-token=${fixtureToken}` });
    const board = await response.json() as { name?: string; columns?: Array<{ name: string; cards: Array<{ title: string }> }> };
    expect(response.status).toBe(200);
    expect(board.name).toBe('Fixture Kanban Board');
    expect(board.columns?.[0]?.name).toBe('Fixture To Do');
    expect(board.columns?.[0]?.cards[0]?.title).toBe('Fixture Card');
  });

  it('returns each approval poll state from fixture records', async () => {
    const pendingResponse = await apiRequest('/api/board-access/fixture-pending-approval');
    expect(pendingResponse.status).toBe(200);
    expect(await pendingResponse.json()).toEqual({ status: 'pending', agentName: 'Fixture Agent' });

    const approvedResponse = await apiRequest('/api/board-access/fixture-approved-approval');
    expect(approvedResponse.status).toBe(200);
    expect(await approvedResponse.json()).toEqual({
      status: 'approved',
      agentName: 'Approved Fixture Agent',
      agentToken: 'fixture-approved-agent-token',
    });

    const expiredResponse = await apiRequest('/api/board-access/fixture-expired-approval');
    expect(expiredResponse.status).toBe(200);
    expect(await expiredResponse.json()).toEqual({ status: 'expired', agentName: 'Expired Fixture Agent' });
  });

  it('reads agent board data through the real bearer-token auth path', async () => {
    const response = await apiRequest(`/api/agent/board?boardId=${fixtureBoardId}`, 'GET', { bearer: agentToken });
    const board = await response.json() as { name?: string; columns?: Array<{ cards: Array<{ title: string }> }> };
    expect(response.status).toBe(200);
    expect(board.name).toBe('Fixture Kanban Board');
    expect(board.columns?.[0]?.cards[0]?.title).toBe('Fixture Card');
  });

  it('forwards chat through a fixture gateway and appends its response to assigned cards', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input) => {
      if (String(input) !== 'https://openclaw.fixture/v1/chat/completions') {
        throw new Error('Unexpected external request in chat fixture.');
      }
      return Response.json({
        id: 'fixture-chat-response',
        choices: [{
          index: 0,
          message: { role: 'assistant', content: 'Fixture chat response' },
          finish_reason: 'stop',
        }],
      });
    }) as typeof fetch;
    try {
      const response = await apiRequest(`/api/agents/${fixtureAgentConfigId}/chat`, 'POST', {
        cookie: `firebase-auth-token=${fixtureToken}`,
        body: { boardId: fixtureBoardId.toString(), messages: [{ role: 'user', content: 'Hello fixture agent' }] },
      });
      const body = await response.json() as { id?: string; choices?: Array<{ message: { content: string } }> };
      expect(response.status).toBe(200);
      expect(body.id).toBe('fixture-chat-response');
      expect(body.choices?.[0]?.message.content).toBe('Fixture chat response');
      const updatedCard = await database?.collection('Card').findOne({ _id: fixtureCardId });
      expect(updatedCard?.description).toContain('Fixture chat response');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('creates a board and default columns only in the local fixture database', async () => {
    const response = await apiRequest('/api/boards', 'POST', {
      cookie: `firebase-auth-token=${fixtureToken}`,
      body: { name: 'Created by parity fixture', description: 'Local-only write test' },
    });
    const board = await response.json() as { id?: string; name?: string; columns?: Array<{ name: string }> };
    expect(response.status).toBe(201);
    expect(board.name).toBe('Created by parity fixture');
    expect(board.columns?.map((column) => column.name)).toEqual(['To Do', 'In Progress', 'Done']);
  });
});

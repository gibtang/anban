import { describe, test, beforeEach, afterEach, expect, mock } from 'bun:test';

// Mock the AWS SDK at the module boundary; SendEmailCommand passes its input through.
let mockSendImpl = mock(async (_input: unknown) => ({ MessageId: 'ses-test-id' }));
const mockClientCtor = mock(() => ({}));

mock.module('@aws-sdk/client-sesv2', () => ({
  SESv2Client: mock(() => ({ send: (...args: unknown[]) => mockSendImpl(...args) })),
  SendEmailCommand: mock((input: unknown) => input),
}));

// Dynamic import: bun's mock.module must be registered before this module loads,
// so a static import would bind the unmocked SDK. Exercises the module-loading boundary.
const {
  notifyNewRegistration,
  sendWelcomeEmail,
  sendTelegramRegistrationAlert,
} = await import('../lib/notifications/registration');

const registration = { email: 'newuser@example.com', userId: 'user-1' };

const fetchMock = mock(async (_input: RequestInfo | URL, _init?: RequestInit) =>
  new Response('{}', { status: 200 }),
);

let savedEnv: Record<string, string | undefined> = {};

function setEnv(vars: Record<string, string>) {
  for (const key of [
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'AWS_REGION',
    'TELEGRAM_BOT_TOKEN',
    'TELEGRAM_CHAT_ID',
  ]) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  for (const [k, v] of Object.entries(vars)) process.env[k] = v;
}

beforeEach(() => {
  savedEnv = {};
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  fetchMock.mockClear();
  // Re-arm: mockClear() wipes implementations recorded on the send mock.
  mockSendImpl = mock(async (_input: unknown) => ({ MessageId: 'ses-test-id' }));
});

afterEach(() => {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('registration notifications', () => {
  test('skips both providers when not configured', async () => {
    setEnv({});
    const emailed = await sendWelcomeEmail(registration);
    const telegraphed = await sendTelegramRegistrationAlert(registration);
    expect(emailed).toBe(false);
    expect(telegraphed).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mockSendImpl).not.toHaveBeenCalled();
  });

  test('sends welcome email via SES with default from address', async () => {
    setEnv({ AWS_ACCESS_KEY_ID: 'AKIATEST', AWS_SECRET_ACCESS_KEY: 'secret' });
    const ok = await sendWelcomeEmail(registration);
    expect(ok).toBe(true);
    expect(mockSendImpl).toHaveBeenCalledTimes(1);
    const input = mockSendImpl.mock.calls[0][0] as {
      FromEmailAddress: string;
      Destination: { ToAddresses: string[] };
      Content: { Simple: { Subject: { Data: string } } };
    };
    expect(input.FromEmailAddress).toBe('Anban <admin@a2z-soft.co>');
    expect(input.Destination.ToAddresses).toEqual(['newuser@example.com']);
    expect(input.Content.Simple.Subject.Data).toBe('Welcome to Anban');
  });

  test('sends telegram alert with configured chat', async () => {
    setEnv({ TELEGRAM_BOT_TOKEN: 'bot123', TELEGRAM_CHAT_ID: '445474989' });
    const ok = await sendTelegramRegistrationAlert(registration);
    expect(ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.telegram.org/botbot123/sendMessage');
    const body = JSON.parse(init.body as string);
    expect(body.chat_id).toBe('445474989');
    expect(body.text).toContain('newuser@example.com');
  });

  test('provider failures never throw out of notifyNewRegistration', async () => {
    setEnv({ AWS_ACCESS_KEY_ID: 'k', AWS_SECRET_ACCESS_KEY: 's', TELEGRAM_BOT_TOKEN: 'b', TELEGRAM_CHAT_ID: '1' });
    mockSendImpl = mock(async () => {
      throw new Error('ThrottlingException');
    });
    globalThis.fetch = (async () => {
      throw new Error('network down');
    }) as unknown as typeof fetch;
    await expect(notifyNewRegistration(registration)).resolves.toBeUndefined();
  });
});

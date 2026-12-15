import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';

const envKeys = [
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_SECRET',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
  'GOOGLE_REFRESH_TOKEN',
  'EMAIL_FROM',
];
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
let isEmailConfigured;
let sendEmailWithGmail;

before(async () => {
  process.env.ACCESS_TOKEN_SECRET = 'test-access-token-secret-at-least-32-characters';
  process.env.REFRESH_TOKEN_SECRET = 'test-refresh-token-secret-at-least-32-characters';
  process.env.GOOGLE_CLIENT_ID = '';
  process.env.GOOGLE_CLIENT_SECRET = '';
  process.env.GOOGLE_REDIRECT_URI = '';
  process.env.GOOGLE_REFRESH_TOKEN = '';
  process.env.EMAIL_FROM = '';

  ({ isEmailConfigured, sendEmailWithGmail } = await import('../services/email.service.js'));
});

after(() => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function decodeRaw(raw) {
  const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(base64 + '='.repeat((4 - base64.length % 4) % 4), 'base64').toString('utf8');
}

test('builds a Gmail multipart message for a registered user recipient', async () => {
  const requests = [];
  const gmail = {
    users: {
      messages: {
        send: async (request) => requests.push(request),
      },
    },
  };

  const sent = await sendEmailWithGmail(gmail, {
    from: 'Pennywise <sender@gmail.com>',
    to: 'registered-user@example.com',
    subject: 'Welcome to Pennywise',
    html: '<p>Welcome, user.</p>',
    text: 'Welcome, user.',
  });

  assert.equal(sent, true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].userId, 'me');
  const mime = decodeRaw(requests[0].requestBody.raw);
  assert.match(mime, /To: registered-user@example\.com/);
  assert.match(mime, /From: Pennywise <sender@gmail\.com>/);
  assert.match(mime, /Content-Type: multipart\/alternative; boundary="pennywise_/);
  assert.match(mime, /Content-Type: text\/plain; charset="UTF-8"/);
  assert.match(mime, /Content-Type: text\/html; charset="UTF-8"/);
  assert.ok(mime.includes(Buffer.from('Welcome, user.', 'utf8').toString('base64')));
});

test('derives a plain-text fallback when only HTML is provided', async () => {
  let raw;
  await sendEmailWithGmail({
    users: { messages: { send: async ({ requestBody }) => { raw = requestBody.raw; } } },
  }, {
    from: 'Pennywise <sender@gmail.com>',
    to: 'user@example.com',
    subject: 'Budget alert',
    html: '<p>Track spending &amp; save.</p>',
  });

  const mime = decodeRaw(raw);
  assert.ok(mime.includes(Buffer.from('Track spending & save.', 'utf8').toString('base64')));
  assert.match(mime, /Content-Type: text\/plain; charset="UTF-8"/);
});

test('returns false for Gmail API failures without logging error details', async () => {
  const log = mock.method(console, 'error', () => {});
  const sent = await sendEmailWithGmail({
    users: {
      messages: {
        send: async () => {
          throw Object.assign(new Error('sensitive response payload'), {
            code: '403',
            response: { status: 403, data: { message: 'private details' } },
          });
        },
      },
    },
  }, {
    from: 'Pennywise <sender@gmail.com>',
    to: 'user@example.com',
    subject: 'Test',
    text: 'Hello',
  });

  assert.equal(sent, false);
  assert.deepEqual(log.mock.calls[0].arguments, [
    'Gmail email delivery failed:',
    { status: 403, code: '403' },
  ]);
  log.mock.restore();
});

test('rejects configuration without Gmail OAuth credentials', () => {
  const warning = mock.method(console, 'warn', () => {});
  assert.equal(isEmailConfigured(), false);
  assert.equal(warning.mock.calls.length, 1);
  warning.mock.restore();
});

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { connectTestDatabase, disconnectTestDatabase } from '../test-support/mongo.js';

const envKeys = [
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_SECRET',
  'NODE_ENV',
  'MONGO_DB',
  'RESEND_API_KEY',
  'EMAIL_FROM',
];
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;
const sentEmails = [];

globalThis.fetch = async (input, init) => {
  if (String(input) === 'https://api.resend.com/emails') {
    sentEmails.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ id: 'test-email-id' }), { status: 200 });
  }
  return originalFetch(input, init);
};

let server;
let baseUrl;

before(async () => {
  process.env.ACCESS_TOKEN_SECRET = 'test-access-token-secret-at-least-32-characters';
  process.env.REFRESH_TOKEN_SECRET = 'test-refresh-token-secret-at-least-32-characters';
  process.env.NODE_ENV = 'test';
  process.env.RESEND_API_KEY = 'test-resend-api-key';
  process.env.EMAIL_FROM = 'Expense Tracker <noreply@example.com>';
  await connectTestDatabase();

  const { default: app } = await import('../app.js');
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server) {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }
  await disconnectTestDatabase();
  globalThis.fetch = originalFetch;

  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function request(route, { method = 'GET', body, token } = {}) {
  return fetch(`${baseUrl}${route}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function register(username) {
  const response = await request('/auth/register', {
    method: 'POST',
    body: {
      email: `${username}@example.com`,
      username,
      password: 'StrongPass123',
    },
  });
  assert.equal(response.status, 201);
  return (await response.json()).accessToken;
}

test('transaction routes', async (t) => {
  await t.test('requires authentication and validates transaction input', async () => {
    const unauthenticated = await request('/transactions');
    assert.equal(unauthenticated.status, 401);

    const token = await register('transaction_owner');
    const invalid = await request('/transactions', {
      method: 'POST',
      token,
      body: { type: 'expense', amount: -10, date: 'not-a-date' },
    });
    assert.equal(invalid.status, 422);
    assert.equal((await invalid.json()).message, 'Validation failed');
  });

  await t.test('creates, lists, and retrieves the signed-in user transactions', async () => {
    const token = await register('transaction_creator');
    const created = await request('/transactions', {
      method: 'POST',
      token,
      body: {
        type: 'expense',
        amount: '1250.50',
        date: '2026-10-27',
        description: 'Groceries',
      },
    });
    assert.equal(created.status, 201);
    const location = created.headers.get('location');
    assert.match(location, /^\/api\/transactions\/[0-9a-f]{24}$/i);

    const { data: transaction } = await created.json();
    assert.equal(transaction.amount, 1250.5);
    assert.equal(transaction.type, 'expense');
    assert.equal(transaction.description, 'Groceries');
    assert.equal('userId' in transaction, false);

    const listed = await request('/transactions?type=expense&page=1&limit=10', { token });
    assert.equal(listed.status, 200);
    const listResult = await listed.json();
    assert.equal(listResult.meta.total, 1);
    assert.equal(listResult.data[0].id, transaction.id);

    const fetched = await request(`/transactions/${transaction.id}`, { token });
    assert.equal(fetched.status, 200);
    assert.equal((await fetched.json()).data.id, transaction.id);
  });

  await t.test('does not expose another user transaction and returns 404 for unknown ids', async () => {
    const ownerToken = await register('transaction_private_owner');
    const otherUserToken = await register('transaction_other_user');
    const created = await request('/transactions', {
      method: 'POST',
      token: ownerToken,
      body: { type: 'income', amount: 80, date: '2026-10-26' },
    });
    const { data: transaction } = await created.json();

    const hidden = await request(`/transactions/${transaction.id}`, { token: otherUserToken });
    assert.equal(hidden.status, 404);
    assert.equal((await hidden.json()).message, 'Transaction not found');

    const otherUsersList = await request('/transactions', { token: otherUserToken });
    assert.equal((await otherUsersList.json()).meta.total, 0);

    const unknown = await request('/transactions/not-a-uuid', { token: ownerToken });
    assert.equal(unknown.status, 422);
  });

  await t.test('updates only supplied fields and deletes the signed-in user transaction', async () => {
    const token = await register('transaction_editor');
    const created = await request('/transactions', {
      method: 'POST',
      token,
      body: {
        type: 'expense',
        amount: 25.5,
        date: '2026-10-25',
        description: 'Coffee',
      },
    });
    const { data: transaction } = await created.json();

    const updated = await request(`/transactions/${transaction.id}`, {
      method: 'PATCH',
      token,
      body: { amount: '40.25', description: null },
    });
    assert.equal(updated.status, 200);
    const updatedTransaction = (await updated.json()).data;
    assert.equal(updatedTransaction.amount, 40.25);
    assert.equal(updatedTransaction.description, null);
    assert.equal(updatedTransaction.type, 'expense');
    assert.equal(updatedTransaction.date, '2026-10-25');

    const unchanged = await request(`/transactions/${transaction.id}`, { token });
    assert.equal((await unchanged.json()).data.amount, 40.25);

    const emptyPatch = await request(`/transactions/${transaction.id}`, {
      method: 'PATCH',
      token,
      body: {},
    });
    assert.equal(emptyPatch.status, 422);

    const invalidPatch = await request(`/transactions/${transaction.id}`, {
      method: 'PATCH',
      token,
      body: { amount: -1 },
    });
    assert.equal(invalidPatch.status, 422);

    const unauthenticatedDelete = await request(`/transactions/${transaction.id}`, {
      method: 'DELETE',
    });
    assert.equal(unauthenticatedDelete.status, 401);

    const deleted = await request(`/transactions/${transaction.id}`, {
      method: 'DELETE',
      token,
    });
    assert.equal(deleted.status, 204);

    const missing = await request(`/transactions/${transaction.id}`, { token });
    assert.equal(missing.status, 404);
  });

  await t.test('prevents users from updating or deleting another user transaction', async () => {
    const ownerToken = await register('transaction_update_owner');
    const otherUserToken = await register('transaction_update_other');
    const created = await request('/transactions', {
      method: 'POST',
      token: ownerToken,
      body: { type: 'income', amount: 80, date: '2026-10-26' },
    });
    const { data: transaction } = await created.json();

    const update = await request(`/transactions/${transaction.id}`, {
      method: 'PATCH',
      token: otherUserToken,
      body: { amount: 100 },
    });
    assert.equal(update.status, 404);

    const deletion = await request(`/transactions/${transaction.id}`, {
      method: 'DELETE',
      token: otherUserToken,
    });
    assert.equal(deletion.status, 404);

    const stillExists = await request(`/transactions/${transaction.id}`, { token: ownerToken });
    assert.equal(stillExists.status, 200);
  });

  await t.test('filters transactions by date, type, category name, and page', async () => {
    const token = await register('transaction_filter_user');
    const { default: User } = await import('../models/User.js');
    const { default: Category } = await import('../models/Category.js');
    const user = await User.findOne({ username: 'transaction_filter_user' });
    const category = await Category.create({ userId: user.id, name: 'Food' });
    const categoryId = category.id;

    const created = await request('/transactions', {
      method: 'POST',
      token,
      body: {
        type: 'expense',
        amount: 25,
        date: '2026-10-25',
        categoryId,
      },
    });
    assert.equal(created.status, 201);

    const filtered = await request('/transactions?from=2026-10-01&to=2026-10-31&type=expense&category=food&page=1', { token });
    assert.equal(filtered.status, 200);
    const result = await filtered.json();
    assert.equal(result.meta.total, 1);
    assert.equal(result.meta.page, 1);

    const noCategoryMatch = await request('/transactions?category=travel&page=1', { token });
    assert.equal((await noCategoryMatch.json()).meta.total, 0);

    const emptyFilters = await request('/transactions?from=&to=&type=&category=&page=', { token });
    assert.equal(emptyFilters.status, 200);
    assert.equal((await emptyFilters.json()).meta.total, 1);
  });

  await t.test('emails once when a category reaches 80% of its monthly budget', async () => {
    sentEmails.length = 0;
    const token = await register('budget_alert_user');
    const { default: User } = await import('../models/User.js');
    const { default: Category } = await import('../models/Category.js');
    const user = await User.findOne({ username: 'budget_alert_user' });
    const category = await Category.create({
      userId: user.id,
      name: 'Food',
      type: 'expense',
    });

    const budget = await request(`/budgets/${category.id}`, {
      method: 'PUT',
      token,
      body: { amount: 100, month: 10, year: 2026 },
    });
    assert.equal(budget.status, 200);

    const createExpense = (amount) => request('/transactions', {
      method: 'POST',
      token,
      body: {
        type: 'expense',
        amount,
        date: '2026-10-25',
        categoryId: category.id,
      },
    });

    assert.equal((await createExpense('79.99')).status, 201);
    assert.equal(sentEmails.filter((email) => email.subject.startsWith('Budget alert:')).length, 0);
    assert.equal((await createExpense('0.01')).status, 201);

    let alerts = sentEmails.filter((email) => email.subject.startsWith('Budget alert:'));
    assert.equal(alerts.length, 1);
    assert.deepEqual(alerts[0].to, ['budget_alert_user@example.com']);
    assert.match(alerts[0].text, /80%/);

    assert.equal((await createExpense('5')).status, 201);
    alerts = sentEmails.filter((email) => email.subject.startsWith('Budget alert:'));
    assert.equal(alerts.length, 1);
  });
});

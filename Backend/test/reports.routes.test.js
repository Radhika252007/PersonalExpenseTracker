import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { connectTestDatabase, disconnectTestDatabase } from '../test-support/mongo.js';

const envKeys = ['ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET', 'NODE_ENV', 'MONGO_DB'];
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

let server;
let baseUrl;
let ownerToken;
let otherUserToken;
let foodCategoryId;
let travelCategoryId;

before(async () => {
  process.env.ACCESS_TOKEN_SECRET = 'test-access-token-secret-at-least-32-characters';
  process.env.REFRESH_TOKEN_SECRET = 'test-refresh-token-secret-at-least-32-characters';
  process.env.NODE_ENV = 'test';
  await connectTestDatabase();

  const { default: app } = await import('../app.js');
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  ownerToken = await register('reports_owner');
  otherUserToken = await register('reports_other');
  const foodResponse = await request('/categories', { method: 'POST', body: { name: 'Food' } });
  const travelResponse = await request('/categories', { method: 'POST', body: { name: 'Travel' } });
  assert.equal(foodResponse.status, 201);
  assert.equal(travelResponse.status, 201);
  foodCategoryId = (await foodResponse.json()).data.id;
  travelCategoryId = (await travelResponse.json()).data.id;

  await createTransaction(ownerToken, {
    type: 'income',
    amount: 1000,
    date: '2026-01-15',
    description: 'Salary',
  });
  const foodTransaction = await createTransaction(ownerToken, {
    type: 'expense',
    amount: 200,
    date: '2026-01-20',
    description: 'Groceries',
  });
  const assignedCategory = await request(`/transactions/${foodTransaction.data.id}`, {
    method: 'PATCH',
    body: { categoryId: foodCategoryId },
  });
  assert.equal(assignedCategory.status, 200);
  await createTransaction(ownerToken, {
    type: 'expense',
    amount: 100,
    date: '2026-01-31',
    categoryId: travelCategoryId,
    description: '=1+1',
  });
  await createTransaction(ownerToken, {
    type: 'expense',
    amount: 50,
    date: '2026-02-01',
    description: 'Uncategorized',
  });
  await createTransaction(otherUserToken, {
    type: 'income',
    amount: 500,
    date: '2026-01-15',
    description: 'Private income',
  });
});

after(async () => {
  if (server) {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }
  await disconnectTestDatabase();

  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function request(route, { method = 'GET', body, token = ownerToken } = {}) {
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
  const response = await request(`/auth/register`, {
    method: 'POST',
    body: {
      email: `${username}@example.com`,
      username,
      password: 'StrongPass123',
    },
    token: '',
  });
  assert.equal(response.status, 201);
  return (await response.json()).accessToken;
}

async function createTransaction(token, body) {
  const response = await request('/transactions', { method: 'POST', body, token });
  assert.equal(response.status, 201);
  return response.json();
}

test('report and budget routes', async (t) => {
  await t.test('creates user-owned categories for budget selection', async () => {
    const duplicate = await request('/categories', { method: 'POST', body: { name: 'food' } });
    assert.equal(duplicate.status, 409);

    const invalid = await request('/categories', { method: 'POST', body: { name: ' ' } });
    assert.equal(invalid.status, 422);

    const otherUserCategory = await request('/categories', {
      method: 'POST',
      token: otherUserToken,
      body: { name: 'Food' },
    });
    assert.equal(otherUserCategory.status, 201);

    const ownerCategories = await request('/categories');
    assert.deepEqual((await ownerCategories.json()).data.map(({ name }) => name), ['Food', 'Travel']);

    const otherUserCategories = await request('/categories', { token: otherUserToken });
    assert.deepEqual((await otherUserCategories.json()).data.map(({ name }) => name), ['Food']);
  });

  await t.test('summarizes only the authenticated user and selected month', async () => {
    const unauthenticated = await request('/reports/summary?month=1&year=2026', { token: '' });
    assert.equal(unauthenticated.status, 401);

    const response = await request('/reports/summary?month=1&year=2026');
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).data, {
      month: 1,
      year: 2026,
      totals: { income: 1000, expenses: 300 },
      savings: 700,
      savingsRate: 70,
      transactionCount: 3,
    });
  });

  await t.test('groups transactions by category and returns all twelve trend months', async () => {
    const categoryResponse = await request('/reports/by-category?from=2026-01-01&to=2026-01-31');
    assert.equal(categoryResponse.status, 200);
    const categoryData = (await categoryResponse.json()).data;
    assert.deepEqual(categoryData.map(({ name, income, expenses }) => ({ name, income, expenses })), [
      { name: 'Food', income: 0, expenses: 200 },
      { name: 'Travel', income: 0, expenses: 100 },
      { name: 'Uncategorized', income: 1000, expenses: 0 },
    ]);

    const trendResponse = await request('/reports/monthly-trend?year=2026');
    assert.equal(trendResponse.status, 200);
    const trend = (await trendResponse.json()).data;
    assert.equal(trend.months.length, 12);
    assert.deepEqual(
      { month: trend.months[0].month, income: trend.months[0].income, expenses: trend.months[0].expenses },
      { month: 1, income: 1000, expenses: 300 },
    );
    assert.deepEqual(
      { month: trend.months[1].month, income: trend.months[1].income, expenses: trend.months[1].expenses },
      { month: 2, income: 0, expenses: 50 },
    );

    const invalidRange = await request('/reports/by-category?from=2026-02-01&to=2026-01-01');
    assert.equal(invalidRange.status, 422);
  });

  await t.test('upserts monthly budgets and returns category spending progress', async () => {
    const created = await request(`/budgets/${foodCategoryId}`, {
      method: 'PUT',
      body: { amount: '250.50', month: 1, year: 2026 },
    });
    assert.equal(created.status, 200);
    const budget = (await created.json()).data;
    assert.equal(budget.category.name, 'Food');
    assert.equal(budget.amount, 250.5);
    assert.equal(budget.spent, 200);
    assert.equal(budget.remaining, 50.5);
    assert.equal(budget.percentUsed, 79.84);

    const updated = await request(`/budgets/${foodCategoryId}`, {
      method: 'PUT',
      body: { amount: 300, month: 1, year: 2026 },
    });
    assert.equal((await updated.json()).data.id, budget.id);

    const listed = await request('/budgets?month=1&year=2026');
    assert.equal(listed.status, 200);
    const result = (await listed.json()).data;
    assert.ok(result.categories.some((category) => category.id === foodCategoryId));
    assert.equal(result.budgets.length, 1);
    assert.equal(result.budgets[0].amount, 300);
    assert.equal(result.budgets[0].spent, 200);

    const forbiddenCategory = await request(`/budgets/${foodCategoryId}`, {
      method: 'PUT',
      token: otherUserToken,
      body: { amount: 100, month: 1, year: 2026 },
    });
    assert.equal(forbiddenCategory.status, 404);

    const invalidAmount = await request(`/budgets/${foodCategoryId}`, {
      method: 'PUT',
      body: { amount: -1 },
    });
    assert.equal(invalidAmount.status, 422);
  });

  await t.test('exports CSV for the user and protects formula-like text', async () => {
    const response = await request('/reports/export?from=2026-01-01&to=2026-01-31');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/csv/);
    assert.match(response.headers.get('content-disposition'), /attachment/);
    const csv = await response.text();
    assert.match(csv, /"Date","Type","Category","Amount","Note"/);
    assert.match(csv, /"'=1\+1"/);
    assert.doesNotMatch(csv, /Private income/);
  });
});

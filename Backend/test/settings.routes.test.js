import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { connectTestDatabase, disconnectTestDatabase } from '../test-support/mongo.js';

const envKeys = ['ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET', 'NODE_ENV', 'MONGO_DB'];
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

let server;
let baseUrl;

before(async () => {
  process.env.ACCESS_TOKEN_SECRET = 'test-access-token-secret-at-least-32-characters';
  process.env.REFRESH_TOKEN_SECRET = 'test-refresh-token-secret-at-least-32-characters';
  process.env.NODE_ENV = 'test';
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

test('settings, account, and category APIs', async (t) => {
  await t.test('persists validated account preferences', async () => {
    const token = await register('settings_owner');
    const unauthenticated = await request('/settings');
    assert.equal(unauthenticated.status, 401);

    const initial = await request('/settings', { token });
    assert.equal(initial.status, 200);
    assert.deepEqual((await initial.json()).data, {
      currency: 'INR',
      dateFormat: 'DD/MM/YYYY',
      theme: 'system',
      language: 'en',
      monthlyBudget: 0,
      budgetResetDay: 1,
      notifications: {
        budgetAlerts: true,
        monthlySummary: true,
        recurringReminders: true,
        transactionAlerts: false,
      },
    });

    const saved = await request('/settings', {
      method: 'PATCH',
      token,
      body: {
        currency: 'EUR',
        dateFormat: 'YYYY-MM-DD',
        theme: 'dark',
        monthlyBudget: 4000,
        budgetResetDay: 15,
        notifications: { budgetAlerts: false, transactionAlerts: true },
      },
    });
    assert.equal(saved.status, 200);
    const data = (await saved.json()).data;
    assert.equal(data.currency, 'EUR');
    assert.equal(data.monthlyBudget, 4000);
    assert.equal(data.budgetResetDay, 15);
    assert.equal(data.notifications.budgetAlerts, false);
    assert.equal(data.notifications.monthlySummary, true);
    assert.equal(data.notifications.transactionAlerts, true);

    const persisted = await request('/settings', { token });
    assert.deepEqual((await persisted.json()).data, data);

    const invalid = await request('/settings', {
      method: 'PATCH',
      token,
      body: { theme: 'neon', unknown: true },
    });
    assert.equal(invalid.status, 422);
  });

  await t.test('updates only the authenticated profile and prevents duplicate email', async () => {
    const ownerToken = await register('profile_owner');
    const otherToken = await register('profile_other');

    const updated = await request('/auth/me', {
      method: 'PATCH',
      token: ownerToken,
      body: { name: 'Updated Name', email: 'new-profile@example.com' },
    });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).user.name, 'Updated Name');

    const duplicateEmail = await request('/auth/me', {
      method: 'PATCH',
      token: ownerToken,
      body: { email: 'profile_other@example.com' },
    });
    assert.equal(duplicateEmail.status, 409);

    const invalid = await request('/auth/me', {
      method: 'PATCH',
      token: ownerToken,
      body: { email: 'not-an-email' },
    });
    assert.equal(invalid.status, 422);

    const ownProfile = await request('/auth/me', { token: ownerToken });
    assert.equal((await ownProfile.json()).user.email, 'new-profile@example.com');
    const unchangedProfile = await request('/auth/me', { token: otherToken });
    assert.equal((await unchangedProfile.json()).user.email, 'profile_other@example.com');
  });

  await t.test('creates, edits, protects, and deletes owned categories', async () => {
    const ownerToken = await register('category_owner');
    const otherToken = await register('category_other');

    const created = await request('/categories', {
      method: 'POST',
      token: ownerToken,
      body: { name: 'Salary', type: 'income' },
    });
    assert.equal(created.status, 201);
    const category = (await created.json()).data;
    assert.equal(category.type, 'income');

    const wrongTransactionType = await request('/transactions', {
      method: 'POST',
      token: ownerToken,
      body: {
        type: 'expense',
        amount: 25,
        date: '2026-11-03',
        categoryId: category.id,
      },
    });
    assert.equal(wrongTransactionType.status, 422);

    const incomeTransaction = await request('/transactions', {
      method: 'POST',
      token: ownerToken,
      body: {
        type: 'income',
        amount: 25,
        date: '2026-11-03',
        categoryId: category.id,
      },
    });
    assert.equal(incomeTransaction.status, 201);
    const transactionId = (await incomeTransaction.json()).data.id;

    const updated = await request(`/categories/${category.id}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { name: 'Paycheck', type: 'both' },
    });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).data.name, 'Paycheck');
    const categoryList = await request('/categories', { token: ownerToken }).then((response) => response.json())
    assert.equal(categoryList.data.find((item) => item.id === category.id).type, 'both');

    const hidden = await request(`/categories/${category.id}`, {
      method: 'PATCH',
      token: otherToken,
      body: { name: 'Not yours' },
    });
    assert.equal(hidden.status, 404);

    const inUse = await request(`/categories/${category.id}`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.equal(inUse.status, 409);

    const removedTransaction = await request(`/transactions/${transactionId}`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.equal(removedTransaction.status, 204);

    const deleted = await request(`/categories/${category.id}`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.equal(deleted.status, 204);
  });

  await t.test('requires the current password to change a password', async () => {
    const token = await register('password_owner');
    const wrongPassword = await request('/auth/password', {
      method: 'PATCH',
      token,
      body: { currentPassword: 'WrongPass123', newPassword: 'NewStrong123' },
    });
    assert.equal(wrongPassword.status, 401);

    const changed = await request('/auth/password', {
      method: 'PATCH',
      token,
      body: { currentPassword: 'StrongPass123', newPassword: 'NewStrong123' },
    });
    assert.equal(changed.status, 204);
    const staleAccessToken = await request('/settings', { token });
    assert.equal(staleAccessToken.status, 401);

    const oldPassword = await request('/auth/login', {
      method: 'POST',
      body: { identifier: 'password_owner', password: 'StrongPass123' },
    });
    assert.equal(oldPassword.status, 401);
    const newPassword = await request('/auth/login', {
      method: 'POST',
      body: { identifier: 'password_owner', password: 'NewStrong123' },
    });
    assert.equal(newPassword.status, 200);
  });

  await t.test('deletes an account and its owned financial data after password confirmation', async () => {
    const token = await register('deletion_owner');
    const { default: User } = await import('../models/User.js');
    const { default: Category } = await import('../models/Category.js');
    const { default: Transaction } = await import('../models/Transaction.js');
    const { default: Budget } = await import('../models/Budget.js');
    const { default: Recurring } = await import('../models/Recurring.js');
    const { default: RefreshToken } = await import('../models/RefreshToken.js');
    const user = await User.findOne({ username: 'deletion_owner' });
    const category = await Category.create({ userId: user.id, name: 'Rent' });
    await Transaction.create({
      userId: user.id,
      type: 'expense',
      amount: 125,
      categoryId: category.id,
      date: new Date('2026-11-01T00:00:00.000Z'),
    });
    await Budget.create({
      userId: user.id,
      categoryId: category.id,
      amount: 500,
      month: 11,
      year: 2026,
    });
    await Recurring.create({
      userId: user.id,
      type: 'expense',
      amount: 500,
      categoryId: category.id,
      description: 'Monthly rent',
      frequency: 'monthly',
      startDate: new Date('2026-11-01T00:00:00.000Z'),
      nextDueDate: new Date('2026-12-01T00:00:00.000Z'),
    });

    const invalidConfirmation = await request('/auth/me', {
      method: 'DELETE',
      token,
      body: { currentPassword: 'WrongPass123' },
    });
    assert.equal(invalidConfirmation.status, 401);
    assert.ok(await User.exists({ _id: user.id }));

    const deleted = await request('/auth/me', {
      method: 'DELETE',
      token,
      body: { currentPassword: 'StrongPass123' },
    });
    assert.equal(deleted.status, 204);
    assert.equal(await User.exists({ _id: user.id }), null);
    assert.equal(await Category.exists({ userId: user.id }), null);
    assert.equal(await Transaction.exists({ userId: user.id }), null);
    assert.equal(await Budget.exists({ userId: user.id }), null);
    assert.equal(await Recurring.exists({ userId: user.id }), null);
    assert.equal(await RefreshToken.exists({ userId: user.id }), null);

    const staleToken = await request('/settings', { token });
    assert.equal(staleToken.status, 401);
  });
});

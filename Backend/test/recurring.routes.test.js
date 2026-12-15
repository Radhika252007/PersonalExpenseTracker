import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, mock, test } from 'node:test';
import { google } from 'googleapis';
import { connectTestDatabase, disconnectTestDatabase } from '../test-support/mongo.js';
import { createFakeGmail } from '../test-support/gmail.js';

const envKeys = [
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_SECRET',
  'NODE_ENV',
  'MONGO_DB',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
  'GOOGLE_REFRESH_TOKEN',
  'EMAIL_FROM',
];
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const sentEmails = [];
const gmailMock = mock.method(google, 'gmail', () => createFakeGmail(sentEmails));

let server;
let baseUrl;
let advanceDueDate;
let processDueRecurring;

before(async () => {
  process.env.ACCESS_TOKEN_SECRET = 'test-access-token-secret-at-least-32-characters';
  process.env.REFRESH_TOKEN_SECRET = 'test-refresh-token-secret-at-least-32-characters';
  process.env.NODE_ENV = 'test';
  process.env.GOOGLE_CLIENT_ID = 'test-client-id';
  process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/oauth2callback';
  process.env.GOOGLE_REFRESH_TOKEN = 'test-refresh-token';
  process.env.EMAIL_FROM = 'Expense Tracker <sender@gmail.com>';
  await connectTestDatabase();

  ({ advanceDueDate, processDueRecurring } = await import('../services/recurring.service.js'));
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
  gmailMock.mock.restore();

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

function dateOffset(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dateOneYearLater(value) {
  const date = new Date(`${value}T00:00:00.000Z`);
  const targetYear = date.getUTCFullYear() + 1;
  const month = date.getUTCMonth();
  const day = Math.min(
    date.getUTCDate(),
    new Date(Date.UTC(targetYear, month + 1, 0)).getUTCDate(),
  );
  return new Date(Date.UTC(targetYear, month, day)).toISOString().slice(0, 10);
}

test('recurring schedule lifecycle and transaction generation', async (t) => {
  await t.test('advances monthly and yearly dates without overflowing short months', () => {
    assert.equal(
      advanceDueDate(new Date('2025-01-31T00:00:00.000Z'), 'monthly').toISOString(),
      '2025-02-28T00:00:00.000Z',
    );
    assert.equal(
      advanceDueDate(new Date('2024-02-29T00:00:00.000Z'), 'yearly').toISOString(),
      '2025-02-28T00:00:00.000Z',
    );
  });

  await t.test('requires authentication and validates dates and frequency', async () => {
    const unauthenticated = await request('/recurring');
    assert.equal(unauthenticated.status, 401);

    const token = await register('recurring_validation');
    const invalid = await request('/recurring', {
      method: 'POST',
      token,
      body: {
        type: 'expense',
        amount: 25,
        frequency: 'hourly',
        startDate: '2026-11-17',
        endDate: '2026-11-16',
      },
    });
    assert.equal(invalid.status, 422);
  });

  await t.test('creates, edits, pauses, resumes, and deletes owned schedules', async () => {
    const ownerToken = await register('recurring_owner');
    const otherToken = await register('recurring_other');
    const { default: User } = await import('../models/User.js');
    const { default: Category } = await import('../models/Category.js');
    const user = await User.findOne({ username: 'recurring_owner' });
    const category = await Category.create({ userId: user.id, name: 'Rent' });
    const dueDate = dateOffset(-1);
    const endDate = dateOffset(800);

    const created = await request('/recurring', {
      method: 'POST',
      token: ownerToken,
      body: {
        type: 'expense',
        amount: '850.50',
        categoryId: category.id,
        description: 'Monthly rent',
        frequency: 'monthly',
        startDate: dueDate,
        nextDueDate: dueDate,
        endDate,
      },
    });
    assert.equal(created.status, 201);
    const { data: schedule } = await created.json();
    assert.equal(schedule.amount, 850.5);
    assert.equal(schedule.categoryName, 'Rent');
    assert.equal(schedule.isActive, true);

    const otherUsersList = await request('/recurring', { token: otherToken });
    assert.deepEqual((await otherUsersList.json()).data, []);

    const hidden = await request(`/recurring/${schedule.id}`, {
      method: 'PATCH',
      token: otherToken,
      body: { isActive: false },
    });
    assert.equal(hidden.status, 404);

    const paused = await request(`/recurring/${schedule.id}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { isActive: false },
    });
    assert.equal((await paused.json()).data.isActive, false);

    const edited = await request(`/recurring/${schedule.id}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { amount: 900, description: 'Updated rent' },
    });
    const updatedSchedule = (await edited.json()).data;
    assert.equal(updatedSchedule.amount, 900);
    assert.equal(updatedSchedule.description, 'Updated rent');

    const resumed = await request(`/recurring/${schedule.id}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { isActive: true },
    });
    assert.equal((await resumed.json()).data.isActive, true);

    const deleted = await request(`/recurring/${schedule.id}`, {
      method: 'DELETE',
      token: otherToken,
    });
    assert.equal(deleted.status, 404);

    const removed = await request(`/recurring/${schedule.id}`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.equal(removed.status, 204);
    const listed = await request('/recurring', { token: ownerToken });
    assert.deepEqual((await listed.json()).data, []);
  });

  await t.test('generates one linked transaction for each due occurrence', async () => {
    const token = await register('recurring_generator');
    const { default: User } = await import('../models/User.js');
    const { default: Category } = await import('../models/Category.js');
    const { default: Recurring } = await import('../models/Recurring.js');
    const { default: Transaction } = await import('../models/Transaction.js');
    const user = await User.findOne({ username: 'recurring_generator' });
    const category = await Category.create({ userId: user.id, name: 'Insurance' });
    const dueDate = dateOffset(-1);
    const endDate = dateOffset(800);

    const created = await request('/recurring', {
      method: 'POST',
      token,
      body: {
        type: 'expense',
        amount: 145,
        categoryId: category.id,
        description: 'Annual premium',
        frequency: 'yearly',
        startDate: dueDate,
        nextDueDate: dueDate,
        endDate,
      },
    });
    assert.equal(created.status, 201);
    const { data: schedule } = await created.json();

    const budget = await request(`/budgets/${category.id}`, {
      method: 'PUT',
      token,
      body: {
        amount: 180,
        month: new Date(`${dueDate}T00:00:00.000Z`).getUTCMonth() + 1,
        year: new Date(`${dueDate}T00:00:00.000Z`).getUTCFullYear(),
      },
    });
    assert.equal(budget.status, 200);
    sentEmails.length = 0;
    const [firstRun, concurrentRun] = await Promise.all([
      processDueRecurring(),
      processDueRecurring(),
    ]);
    assert.equal(firstRun + concurrentRun, 1);

    const transactions = await Transaction.find({ recurringId: schedule.id }).lean();
    assert.equal(transactions.length, 1);
    assert.equal(transactions[0].amount, 145);
    assert.equal(transactions[0].categoryId.toString(), category.id);
    assert.equal(transactions[0].isRecurring, true);
    assert.equal(transactions[0].recurrence, 'yearly');
    assert.equal(transactions[0].note, 'Annual premium');
    assert.equal(transactions[0].recurrenceDate.toISOString().slice(0, 10), dueDate);
    const budgetAlerts = sentEmails.filter((email) => email.subject.startsWith('Budget alert:'));
    assert.equal(budgetAlerts.length, 1);
    assert.deepEqual(budgetAlerts[0].to, ['recurring_generator@example.com']);
    await assert.rejects(
      Transaction.create({
        userId: user.id,
        type: 'expense',
        amount: 145,
        categoryId: category.id,
        date: dueDate,
        note: 'Duplicate occurrence',
        isRecurring: true,
        recurrence: 'yearly',
        recurringId: schedule.id,
        recurrenceDate: dueDate,
      }),
      (error) => error.code === 11000,
    );

    const advanced = await Recurring.findById(schedule.id).lean();
    assert.equal(advanced.nextDueDate.toISOString().slice(0, 10), dateOneYearLater(dueDate));
    assert.equal(advanced.isActive, true);

    const secondRun = await processDueRecurring();
    assert.equal(secondRun, 0);
    assert.equal(await Transaction.countDocuments({ recurringId: schedule.id }), 1);
  });
});

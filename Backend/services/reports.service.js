import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';

const roundAmount = (amount) => Number(amount.toFixed(2));

function monthRange(month, year) {
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1)),
  };
}

function dateMatch(from, to) {
  const date = {};
  if (from) date.$gte = new Date(`${from}T00:00:00.000Z`);
  if (to) {
    const end = new Date(`${to}T00:00:00.000Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    date.$lt = end;
  }
  return Object.keys(date).length ? { date } : {};
}

function categoryLookup(localField, userId) {
  return [
    {
      $lookup: {
        from: Category.collection.name,
        let: { categoryId: localField, userId },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$_id', '$$categoryId'] },
                  {
                    $or: [
                      { $eq: ['$userId', '$$userId'] },
                      { $eq: ['$userId', null] },
                    ],
                  },
                ],
              },
            },
          },
          { $project: { name: 1, icon: 1, color: 1 } },
        ],
        as: 'category',
      },
    },
    { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
  ];
}

async function getSummary(userId, { month, year }) {
  const now = new Date();
  const selectedMonth = month || now.getUTCMonth() + 1;
  const selectedYear = year || now.getUTCFullYear();
  const { start, end } = monthRange(selectedMonth, selectedYear);
  const [result] = await Transaction.aggregate([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        date: { $gte: start, $lt: end },
      },
    },
    {
      $group: {
        _id: null,
        income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] } },
        expenses: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] } },
        transactionCount: { $sum: 1 },
      },
    },
  ]);
  const income = roundAmount(result?.income || 0);
  const expenses = roundAmount(result?.expenses || 0);
  const savings = roundAmount(income - expenses);

  return {
    month: selectedMonth,
    year: selectedYear,
    totals: { income, expenses },
    savings,
    savingsRate: income ? roundAmount((savings / income) * 100) : 0,
    transactionCount: result?.transactionCount || 0,
  };
}

async function getByCategory(userId, { from, to }) {
  const objectId = new mongoose.Types.ObjectId(userId);
  const rows = await Transaction.aggregate([
    { $match: { userId: objectId, ...dateMatch(from, to) } },
    {
      $group: {
        _id: '$categoryId',
        income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] } },
        expenses: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] } },
      },
    },
    ...categoryLookup('$_id', objectId),
    {
      $project: {
        _id: 0,
        categoryId: '$_id',
        name: { $ifNull: ['$category.name', 'Uncategorized'] },
        income: 1,
        expenses: 1,
        total: { $add: ['$income', '$expenses'] },
      },
    },
    { $sort: { expenses: -1, name: 1 } },
  ]);

  return rows.map((row) => ({
    categoryId: row.categoryId?.toString() ?? null,
    name: row.name,
    income: roundAmount(row.income),
    expenses: roundAmount(row.expenses),
    total: roundAmount(row.total),
  }));
}

async function getMonthlyTrend(userId, { year }) {
  const selectedYear = year || new Date().getUTCFullYear();
  const start = new Date(Date.UTC(selectedYear, 0, 1));
  const end = new Date(Date.UTC(selectedYear + 1, 0, 1));
  const totals = await Transaction.aggregate([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        date: { $gte: start, $lt: end },
      },
    },
    {
      $group: {
        _id: { $month: '$date' },
        income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] } },
        expenses: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] } },
      },
    },
  ]);
  const byMonth = new Map(totals.map((entry) => [entry._id, entry]));
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const total = byMonth.get(month);
    const income = roundAmount(total?.income || 0);
    const expenses = roundAmount(total?.expenses || 0);
    return {
      month,
      label: new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
        .format(new Date(Date.UTC(selectedYear, index, 1))),
      income,
      expenses,
      savings: roundAmount(income - expenses),
    };
  });

  return { year: selectedYear, months };
}

async function getExportRows(userId, { from, to }) {
  const objectId = new mongoose.Types.ObjectId(userId);
  return Transaction.aggregate([
    { $match: { userId: objectId, ...dateMatch(from, to) } },
    { $sort: { date: -1, createdAt: -1 } },
    ...categoryLookup('$categoryId', objectId),
    {
      $project: {
        _id: 0,
        date: 1,
        type: 1,
        amount: 1,
        note: 1,
        category: { $ifNull: ['$category.name', 'Uncategorized'] },
      },
    },
  ]);
}

export { getByCategory, getExportRows, getMonthlyTrend, getSummary };

import mongoose from 'mongoose';
import Budget from '../models/Budget.js';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import HttpError from '../errors/error.js';
import { notifyBudgetThreshold } from './budget-notifications.service.js';

function selectedPeriod({ month, year } = {}) {
  const now = new Date();
  return {
    month: month || now.getUTCMonth() + 1,
    year: year || now.getUTCFullYear(),
  };
}

function periodRange(month, year) {
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1)),
  };
}

const roundAmount = (amount) => Number(amount.toFixed(2));

async function listBudgets(userId, period) {
  const objectId = new mongoose.Types.ObjectId(userId);
  const { month, year } = selectedPeriod(period);
  const { start, end } = periodRange(month, year);
  const budgets = await Budget.find({ userId: objectId, month, year })
    .sort({ categoryId: 1 })
    .lean();
  const categoryIds = budgets.map((budget) => budget.categoryId);
  const [categories, spending] = await Promise.all([
    Category.find({ $or: [{ userId: objectId }, { userId: null }] })
      .select('name icon color type')
      .sort({ name: 1 })
      .lean(),
    categoryIds.length
      ? Transaction.aggregate([
        {
          $match: {
            userId: objectId,
            type: 'expense',
            categoryId: { $in: categoryIds },
            date: { $gte: start, $lt: end },
          },
        },
        { $group: { _id: '$categoryId', spent: { $sum: '$amount' } } },
      ])
      : [],
  ]);
  const categoryById = new Map(categories.map((category) => [category._id.toString(), category]));
  const spendingByCategory = new Map(spending.map((item) => [item._id.toString(), item.spent]));

  return {
    month,
    year,
    categories: categories.filter((category) => !category.type || ['expense', 'both'].includes(category.type)).map((category) => ({
      id: category._id.toString(),
      name: category.name,
      icon: category.icon,
      color: category.color,
      type: category.type || 'both',
    })),
    budgets: budgets.map((budget) => {
      const categoryId = budget.categoryId.toString();
      const category = categoryById.get(categoryId);
      const amount = roundAmount(budget.amount);
      const spent = roundAmount(spendingByCategory.get(categoryId) || 0);
      return {
        id: budget._id.toString(),
        categoryId,
        category: {
          id: categoryId,
          name: category?.name || 'Unknown category',
          icon: category?.icon || '',
          color: category?.color || '',
        },
        amount,
        spent,
        remaining: roundAmount(amount - spent),
        percentUsed: amount
          ? roundAmount((spent / amount) * 100)
          : (spent ? 100 : 0),
        month,
        year,
      };
    }),
  };
}

async function setBudget(userId, categoryId, { amount, month, year }) {
  const objectId = new mongoose.Types.ObjectId(userId);
  const categoryObjectId = new mongoose.Types.ObjectId(categoryId);
  const category = await Category.findOne({
    _id: categoryObjectId,
    $or: [{ userId: objectId }, { userId: null }],
  }).select('type');
  if (!category) throw new HttpError(404, 'Category not found');
  if (category.type === 'income') throw new HttpError(422, 'Only expense categories can have a budget');

  const period = selectedPeriod({ month, year });
  const filter = {
    userId: objectId,
    categoryId: categoryObjectId,
    ...period,
  };
  let budget;
  try {
    budget = await Budget.findOneAndUpdate(
      filter,
      { $set: { amount } },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    budget = await Budget.findOneAndUpdate(
      filter,
      { $set: { amount } },
      { returnDocument: 'after', runValidators: true },
    );
  }

  const result = await listBudgets(userId, period);
  const savedBudget = result.budgets.find((entry) => entry.categoryId === categoryObjectId.toString());
  await notifyBudgetThreshold(userId, categoryObjectId, new Date(Date.UTC(period.year, period.month - 1, 1)));
  return savedBudget;
}

export { listBudgets, setBudget };

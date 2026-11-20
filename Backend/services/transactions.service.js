import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import HttpError from '../errors/error.js';
import { notifyBudgetThreshold } from './budget-notifications.service.js';

function toUtcDate(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

async function findOwnedCategory(userId, categoryId, type) {
  if (!mongoose.isObjectIdOrHexString(categoryId)) return false;
  const category = await Category.findOne({
    _id: categoryId,
    $or: [{ userId }, { userId: null }],
  }).select('type').lean();
  return Boolean(category && (!category.type || category.type === 'both' || category.type === type));
}

async function listTransactions(userId, filters) {
  const { page = 1, limit = 20, type, category, categoryId, from, to } = filters;
  const query = { userId };

  if (type) query.type = type;
  if (categoryId) query.categoryId = categoryId;
  if (from || to) {
    query.date = {};
    if (from) query.date.$gte = toUtcDate(from);
    if (to) {
      const exclusiveEnd = toUtcDate(to);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      query.date.$lt = exclusiveEnd;
    }
  }
  if (category) {
    const escapedName = category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchingCategory = await Category.findOne({
      $or: [{ userId }, { userId: null }],
      name: new RegExp(`^${escapedName}$`, 'i'),
    }).select('_id');
    if (!matchingCategory
      || (categoryId && matchingCategory.id !== categoryId.toLowerCase())) {
      return { transactions: [], page, limit, total: 0 };
    }
    query.categoryId = matchingCategory._id;
  }

  const [transactions, total] = await Promise.all([
    Transaction.find(query)
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Transaction.countDocuments(query),
  ]);

  return { transactions, page, limit, total };
}

async function getTransaction(userId, transactionId) {
  const transaction = await Transaction.findOne({ _id: transactionId, userId });
  if (!transaction) throw new HttpError(404, 'Transaction not found');
  return transaction;
}

async function createTransaction(userId, values) {
  const {
    type,
    amount,
    date,
    categoryId = null,
    description = null,
  } = values;

  if (categoryId && !(await findOwnedCategory(userId, categoryId, type))) {
    throw new HttpError(422, 'Validation failed');
  }

  const transaction = new Transaction({
    userId,
    type,
    amount: amount / 100,
    date: toUtcDate(date),
    categoryId,
    note: description,
  });
  await transaction.save();
  if (transaction.type === 'expense' && transaction.categoryId) {
    await notifyBudgetThreshold(userId, transaction.categoryId, transaction.date);
  }
  return transaction;
}

async function updateTransaction(userId, transactionId, values) {
  const transaction = await Transaction.findOne({ _id: transactionId, userId });
  if (!transaction) throw new HttpError(404, 'Transaction not found');

  const categoryId = Object.hasOwn(values, 'categoryId') ? values.categoryId : transaction.categoryId;
  const type = values.type || transaction.type;
  if (categoryId && !(await findOwnedCategory(userId, categoryId, type))) {
    throw new HttpError(422, 'Validation failed');
  }

  for (const field of ['type', 'categoryId']) {
    if (Object.hasOwn(values, field)) transaction[field] = values[field];
  }
  if (Object.hasOwn(values, 'date')) transaction.date = toUtcDate(values.date);
  if (Object.hasOwn(values, 'description')) transaction.note = values.description;
  if (Object.hasOwn(values, 'amount')) transaction.amount = values.amount / 100;

  await transaction.save();
  if (transaction.type === 'expense' && transaction.categoryId) {
    await notifyBudgetThreshold(userId, transaction.categoryId, transaction.date);
  }
  return transaction;
}

async function deleteTransaction(userId, transactionId) {
  const transaction = await Transaction.findOneAndDelete({ _id: transactionId, userId });
  if (!transaction) throw new HttpError(404, 'Transaction not found');
}

export {
  createTransaction,
  deleteTransaction,
  getTransaction,
  listTransactions,
  updateTransaction,
};

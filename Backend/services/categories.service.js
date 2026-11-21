import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Budget from '../models/Budget.js';
import Recurring from '../models/Recurring.js';
import Transaction from '../models/Transaction.js';
import HttpError from '../errors/error.js';

async function listCategories(userId) {
  const ownerId = new mongoose.Types.ObjectId(userId);
  const categories = await Category.find({
    $or: [{ userId: ownerId }, { userId: null }],
  })
    .select('name icon color type')
    .sort({ name: 1 })
    .lean();

  return categories.map((category) => ({
    id: category._id.toString(),
    name: category.name,
    icon: category.icon,
    color: category.color,
    type: category.type || 'both',
  }));
}

async function createCategory(userId, { name, type = 'both' }) {
  const ownerId = new mongoose.Types.ObjectId(userId);
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existing = await Category.findOne({
    userId: ownerId,
    name: new RegExp(`^${escapedName}$`, 'i'),
  });
  if (existing) throw new HttpError(409, 'A category with this name already exists');

  return Category.create({ userId: ownerId, name, type });
}

async function updateCategory(userId, categoryId, values) {
  const category = await Category.findOne({ _id: categoryId, userId });
  if (!category) throw new HttpError(404, 'Category not found');

  if (Object.hasOwn(values, 'name') && values.name.toLowerCase() !== category.name.toLowerCase()) {
    const duplicate = await Category.exists({
      userId,
      _id: { $ne: category._id },
      name: new RegExp(`^${values.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    });
    if (duplicate) throw new HttpError(409, 'A category with this name already exists');
  }

  if (Object.hasOwn(values, 'name')) category.name = values.name;
  if (Object.hasOwn(values, 'type')) {
    if (values.type !== category.type && values.type !== 'both') {
      const incompatibleType = values.type === 'income' ? 'expense' : 'income';
      const [hasIncompatibleTransaction, hasIncompatibleSchedule, hasBudget] = await Promise.all([
        Transaction.exists({ userId, categoryId, type: incompatibleType }),
        Recurring.exists({ userId, categoryId, type: incompatibleType }),
        values.type === 'income' ? Budget.exists({ userId, categoryId }) : false,
      ]);
      if (hasIncompatibleTransaction || hasIncompatibleSchedule || hasBudget) {
        throw new HttpError(409, 'Category type cannot be changed while it is used by incompatible financial records.');
      }
    }
    category.type = values.type;
  }
  await category.save();
  return category;
}

async function deleteCategory(userId, categoryId) {
  const category = await Category.findOne({ _id: categoryId, userId }).select('_id');
  if (!category) throw new HttpError(404, 'Category not found');

  const [hasTransactions, hasBudgets, hasSchedules] = await Promise.all([
    Transaction.exists({ userId, categoryId }),
    Budget.exists({ userId, categoryId }),
    Recurring.exists({ userId, categoryId }),
  ]);
  if (hasTransactions || hasBudgets || hasSchedules) {
    throw new HttpError(409, 'This category is in use. Remove its transactions, budgets, or recurring schedules before deleting it.');
  }

  await Category.deleteOne({ _id: category._id, userId });
}

export { createCategory, deleteCategory, listCategories, updateCategory };

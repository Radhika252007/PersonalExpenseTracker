import mongoose from 'mongoose';
import Budget from '../models/Budget.js';
import BudgetAlert from '../models/BudgetAlert.js';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { isEmailConfigured, sendBudgetAlertEmail } from './email.service.js';

const ALERT_THRESHOLD = 0.8;

async function notifyBudgetThreshold(userId, categoryId, date) {
  try {
    if (!isEmailConfigured()) {
      return;
    }

    const userObjectId = new mongoose.Types.ObjectId(userId.toString());
    const categoryObjectId = new mongoose.Types.ObjectId(categoryId.toString());
    const month = date.getUTCMonth() + 1;
    const year = date.getUTCFullYear();
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));
    const [user, budget, category, [spending]] = await Promise.all([
      User.findById(userObjectId).select('email name currency settings.notifications.budgetAlerts').lean(),
      Budget.findOne({ userId: userObjectId, categoryId: categoryObjectId, month, year }).lean(),
      Category.findById(categoryObjectId).select('name').lean(),
      Transaction.aggregate([
        {
          $match: {
            userId: userObjectId,
            categoryId: categoryObjectId,
            type: 'expense',
            date: { $gte: start, $lt: end },
          },
        },
        { $group: { _id: null, amount: { $sum: '$amount' } } },
      ]),
    ]);

    const spent = spending?.amount || 0;
    if (!user || user.settings?.notifications?.budgetAlerts === false
      || !budget || spent <= 0 || spent < budget.amount * ALERT_THRESHOLD) {
      return;
    }

    let alert;
    try {
      alert = await BudgetAlert.create({
        userId: userObjectId,
        categoryId: categoryObjectId,
        month,
        year,
      });
    } catch (error) {
      if (error.code === 11000) return;
      throw error;
    }

    const sent = await sendBudgetAlertEmail({
      user,
      category: category?.name || 'category',
      spent,
      budget: budget.amount,
      month,
      year,
    });
    if (!sent) {
      await BudgetAlert.deleteOne({ _id: alert._id });
    }
  } catch (error) {
    console.error('Budget alert processing failed:', error);
  }
}

export { notifyBudgetThreshold };

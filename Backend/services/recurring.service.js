import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Recurring from '../models/Recurring.js';
import Transaction from '../models/Transaction.js';
import HttpError from '../errors/error.js';
import { notifyBudgetThreshold } from './budget-notifications.service.js';

function toUtcDate(value) {
  return new Date(`${value}T00:00:00.000Z`);
}

function asDateString(value) {
  return value.toISOString().slice(0, 10);
}

function advanceDueDate(value, frequency) {
  const date = new Date(value);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const time = [
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
    date.getUTCMilliseconds(),
  ];

  if (frequency === 'daily') date.setUTCDate(day + 1);
  else if (frequency === 'weekly') date.setUTCDate(day + 7);
  else {
    const targetYear = frequency === 'yearly' ? year + 1 : year;
    const targetMonth = frequency === 'yearly' ? month : month + 1;
    const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    return new Date(Date.UTC(
      targetYear,
      targetMonth,
      Math.min(day, lastDay),
      ...time,
    ));
  }

  return date;
}

async function findOwnedCategory(userId, categoryId, type) {
  if (!categoryId) return true;
  if (!mongoose.isObjectIdOrHexString(categoryId)) return false;
  const category = await Category.findOne({
    _id: categoryId,
    $or: [{ userId }, { userId: null }],
  }).select('type').lean();
  return Boolean(category && (!category.type || category.type === 'both' || category.type === type));
}

async function listRecurringSchedules(userId) {
  return Recurring.find({ userId })
    .populate('categoryId', 'name icon color')
    .sort({ nextDueDate: 1, createdAt: -1 })
    .lean();
}

async function createRecurringSchedule(userId, values) {
  const {
    type,
    amount,
    categoryId = null,
    description = '',
    frequency,
    startDate,
    nextDueDate = startDate,
    endDate = null,
    isActive = true,
  } = values;

  if (!(await findOwnedCategory(userId, categoryId, type))) {
    throw new HttpError(422, 'Validation failed');
  }

  const schedule = await Recurring.create({
    userId,
    type,
    amount,
    categoryId,
    description,
    frequency,
    startDate: toUtcDate(startDate),
    nextDueDate: toUtcDate(nextDueDate),
    endDate: endDate ? toUtcDate(endDate) : null,
    isActive,
  });
  return schedule.populate('categoryId', 'name icon color');
}

async function updateRecurringSchedule(userId, scheduleId, values) {
  const schedule = await Recurring.findOne({ _id: scheduleId, userId });
  if (!schedule) throw new HttpError(404, 'Recurring schedule not found');

  const categoryId = Object.hasOwn(values, 'categoryId') ? values.categoryId : schedule.categoryId;
  const type = values.type || schedule.type;
  if (categoryId && !(await findOwnedCategory(userId, categoryId, type))) {
    throw new HttpError(422, 'Validation failed');
  }

  const startDate = Object.hasOwn(values, 'startDate')
    ? toUtcDate(values.startDate)
    : schedule.startDate;
  const nextDueDate = Object.hasOwn(values, 'nextDueDate')
    ? toUtcDate(values.nextDueDate)
    : schedule.nextDueDate;
  const endDate = Object.hasOwn(values, 'endDate')
    ? (values.endDate ? toUtcDate(values.endDate) : null)
    : schedule.endDate;
  if (nextDueDate < startDate || (endDate && nextDueDate > endDate)) {
    throw new HttpError(422, 'Dates must satisfy startDate <= nextDueDate <= endDate');
  }

  for (const field of ['type', 'amount', 'categoryId', 'description', 'frequency', 'isActive']) {
    if (Object.hasOwn(values, field)) schedule[field] = values[field];
  }
  if (Object.hasOwn(values, 'startDate')) schedule.startDate = startDate;
  if (Object.hasOwn(values, 'nextDueDate')) schedule.nextDueDate = nextDueDate;
  if (Object.hasOwn(values, 'endDate')) schedule.endDate = endDate;

  await schedule.save();
  return schedule;
}

async function deleteRecurringSchedule(userId, scheduleId) {
  const result = await Recurring.deleteOne({ _id: scheduleId, userId });
  if (result.deletedCount === 0) throw new HttpError(404, 'Recurring schedule not found');
}

async function processDueRecurring(now = new Date()) {
  const dueSchedules = await Recurring.find({
    isActive: true,
    nextDueDate: { $lte: now },
  }).select('_id').lean();
  let generated = 0;
  const failures = [];

  for (const { _id } of dueSchedules) {
    const session = await mongoose.startSession();
    let occurrenceGenerated = false;
    let occurrenceCommitted = false;
    let budgetAlertCandidate;
    try {
      await session.withTransaction(async () => {
        const schedule = await Recurring.findOne({
          _id,
          isActive: true,
          nextDueDate: { $lte: now },
        }).session(session);
        if (!schedule) return;

        const occurrenceDate = schedule.nextDueDate;
        if (schedule.endDate && occurrenceDate > schedule.endDate) {
          schedule.isActive = false;
          await schedule.save({ session });
          return;
        }

        const nextDueDate = advanceDueDate(occurrenceDate, schedule.frequency);
        schedule.nextDueDate = nextDueDate;
        if (schedule.endDate && nextDueDate > schedule.endDate) {
          schedule.isActive = false;
        }
        await schedule.save({ session });
        await Transaction.create([{
          userId: schedule.userId,
          type: schedule.type,
          amount: schedule.amount,
          categoryId: schedule.categoryId,
          date: occurrenceDate,
          note: schedule.description,
          isRecurring: true,
          recurrence: schedule.frequency,
          recurringId: schedule._id,
          recurrenceDate: occurrenceDate,
        }], { session });
        occurrenceGenerated = true;
        if (schedule.type === 'expense' && schedule.categoryId) {
          budgetAlertCandidate = {
            userId: schedule.userId,
            categoryId: schedule.categoryId,
            date: occurrenceDate,
          };
        }
      });
      occurrenceCommitted = occurrenceGenerated;
    } catch (error) {
      failures.push(error);
    } finally {
      await session.endSession();
    }
    if (occurrenceCommitted) {
      generated += 1;
      if (budgetAlertCandidate) {
        await notifyBudgetThreshold(
          budgetAlertCandidate.userId,
          budgetAlertCandidate.categoryId,
          budgetAlertCandidate.date,
        );
      }
    }
  }

  if (failures.length) {
    throw new AggregateError(failures, 'Some recurring transactions could not be generated');
  }
  return generated;
}

export {
  advanceDueDate,
  asDateString,
  createRecurringSchedule,
  deleteRecurringSchedule,
  listRecurringSchedules,
  processDueRecurring,
  updateRecurringSchedule,
};

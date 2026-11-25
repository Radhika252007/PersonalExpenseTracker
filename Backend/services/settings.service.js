import HttpError from '../errors/error.js';
import User from '../models/User.js';

const notificationKeys = [
  'budgetAlerts',
  'monthlySummary',
  'recurringReminders',
  'transactionAlerts',
];

function toSettingsDto(user) {
  const settings = user.settings || {};
  const notifications = settings.notifications || {};
  return {
    currency: user.currency,
    dateFormat: settings.dateFormat,
    theme: settings.theme,
    language: settings.language,
    monthlyBudget: settings.monthlyBudget,
    budgetResetDay: settings.budgetResetDay,
    notifications: Object.fromEntries(
      notificationKeys.map((key) => [key, notifications[key]]),
    ),
  };
}

async function getSettings(userId) {
  const user = await User.findById(userId);
  if (!user) throw new HttpError(401, 'User no longer exists');
  return toSettingsDto(user);
}

async function updateSettings(userId, values) {
  const user = await User.findById(userId);
  if (!user) throw new HttpError(401, 'User no longer exists');

  if (Object.hasOwn(values, 'currency')) user.currency = values.currency;
  for (const field of ['dateFormat', 'theme', 'language', 'monthlyBudget', 'budgetResetDay']) {
    if (Object.hasOwn(values, field)) user.settings[field] = values[field];
  }
  if (Object.hasOwn(values, 'notifications')) {
    for (const key of notificationKeys) {
      if (Object.hasOwn(values.notifications, key)) {
        user.settings.notifications[key] = values.notifications[key];
      }
    }
  }

  await user.save();
  return toSettingsDto(user);
}

export { getSettings, updateSettings };

import { body } from 'express-validator';

const notificationKeys = [
  'budgetAlerts',
  'monthlySummary',
  'recurringReminders',
  'transactionAlerts',
];
const allowedFields = [
  'currency',
  'dateFormat',
  'theme',
  'language',
  'monthlyBudget',
  'budgetResetDay',
  'notifications',
];

const settingsRules = [
  body().custom((_, { req }) => {
    const keys = Object.keys(req.body || {});
    return keys.length > 0 && keys.every((field) => allowedFields.includes(field));
  }).withMessage('Only supported settings can be provided'),
  body('currency')
    .optional()
    .isIn(['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'])
    .withMessage('currency is not supported'),
  body('dateFormat')
    .optional()
    .isIn(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'])
    .withMessage('dateFormat is not supported'),
  body('theme')
    .optional()
    .isIn(['light', 'dark', 'system'])
    .withMessage('theme is not supported'),
  body('language')
    .optional()
    .isIn(['en'])
    .withMessage('language is not supported'),
  body('monthlyBudget')
    .optional()
    .isFloat({ min: 0, max: 999999999.99 })
    .withMessage('monthlyBudget must be between 0 and 999999999.99')
    .toFloat(),
  body('budgetResetDay')
    .optional()
    .isInt({ min: 1, max: 28 })
    .withMessage('budgetResetDay must be between 1 and 28')
    .toInt(),
  body('notifications')
    .optional()
    .isObject().withMessage('notifications must be an object').bail()
    .custom((notifications) => {
      const keys = Object.keys(notifications);
      return keys.length > 0
        && keys.every((key) => notificationKeys.includes(key)
          && typeof notifications[key] === 'boolean');
    })
    .withMessage('notifications must contain supported boolean preferences'),
];

export { settingsRules };

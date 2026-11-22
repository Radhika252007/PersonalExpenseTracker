import { body, param } from 'express-validator';

const budgetCategoryIdRules = [
  param('categoryId').isMongoId().withMessage('categoryId must be a valid id'),
];

const budgetUpdateRules = [
  body().custom((_, { req }) => Object.keys(req.body || {})
    .every((field) => ['amount', 'month', 'year'].includes(field)))
    .withMessage('Only amount, month, and year can be provided'),
  body('amount')
    .custom((value) => (
      (typeof value === 'number' || typeof value === 'string')
      && /^\d{1,9}(\.\d{1,2})?$/.test(String(value))
      && Number(value) >= 0
    ))
    .withMessage('amount must be a non-negative number with at most 2 decimal places')
    .bail()
    .customSanitizer((value) => Number(value)),
  body('month')
    .optional()
    .isInt({ min: 1, max: 12 }).withMessage('month must be between 1 and 12')
    .toInt(),
  body('year')
    .optional()
    .isInt({ min: 1, max: 9999 }).withMessage('year must be a valid year')
    .toInt(),
];

export { budgetCategoryIdRules, budgetUpdateRules };

import { body, param } from 'express-validator';

const TYPES = ['income', 'expense'];
const FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'];
const DATE_OPTS = { format: 'YYYY-MM-DD', strictMode: true, delimiters: ['-'] };
const AMOUNT_RE = /^\d{1,9}(\.\d{1,2})?$/;
const EDITABLE_FIELDS = [
  'type',
  'amount',
  'categoryId',
  'description',
  'frequency',
  'startDate',
  'nextDueDate',
  'endDate',
  'isActive',
];

const onlyRecurringFields = body().custom((_, { req }) => {
  const fields = Object.keys(req.body || {});
  return fields.length > 0 && fields.every((field) => EDITABLE_FIELDS.includes(field));
}).withMessage('Provide valid recurring schedule fields');

const scheduleFields = [
  body('type')
    .isString().withMessage('Type is required').bail()
    .isIn(TYPES).withMessage(`Type must be one of: ${TYPES.join(', ')}`),
  body('amount')
    .custom((value) => (
      (typeof value === 'number' || typeof value === 'string')
      && AMOUNT_RE.test(String(value))
      && Number(value) > 0
    ))
    .withMessage('Amount must be a positive number with at most 2 decimal places')
    .bail()
    .customSanitizer((value) => Number(value)),
  body('categoryId')
    .optional({ values: 'null' })
    .isMongoId().withMessage('categoryId must be a valid id'),
  body('description')
    .optional({ values: 'null' })
    .isString().withMessage('Description must be text').bail()
    .trim()
    .isLength({ max: 200 }).withMessage('Description must be 200 characters or fewer')
    .customSanitizer((value) => value.replace(/[\u0000-\u001F\u007F]/g, '')),
  body('frequency')
    .isString().withMessage('Frequency is required').bail()
    .isIn(FREQUENCIES).withMessage(`Frequency must be one of: ${FREQUENCIES.join(', ')}`),
  body('startDate')
    .isString().withMessage('startDate is required (YYYY-MM-DD)').bail()
    .isDate(DATE_OPTS).withMessage('startDate must be a valid date in YYYY-MM-DD format'),
  body('nextDueDate')
    .optional()
    .isString().withMessage('nextDueDate must be text').bail()
    .isDate(DATE_OPTS).withMessage('nextDueDate must be a valid date in YYYY-MM-DD format'),
  body('endDate')
    .optional({ values: 'null' })
    .isString().withMessage('endDate must be text').bail()
    .isDate(DATE_OPTS).withMessage('endDate must be a valid date in YYYY-MM-DD format'),
  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be a boolean')
    .toBoolean(),
];

const createRecurringRules = [
  onlyRecurringFields,
  ...scheduleFields,
  body().custom((_, { req }) => {
    const nextDueDate = req.body.nextDueDate || req.body.startDate;
    return nextDueDate >= req.body.startDate
      && (!req.body.endDate || req.body.endDate >= nextDueDate);
  }).withMessage('Dates must satisfy startDate <= nextDueDate <= endDate'),
];

const updateRecurringRules = [
  onlyRecurringFields,
  body('type')
    .optional()
    .isString().withMessage('Type must be text').bail()
    .isIn(TYPES).withMessage(`Type must be one of: ${TYPES.join(', ')}`),
  body('amount')
    .optional()
    .custom((value) => (
      (typeof value === 'number' || typeof value === 'string')
      && AMOUNT_RE.test(String(value))
      && Number(value) > 0
    ))
    .withMessage('Amount must be a positive number with at most 2 decimal places')
    .bail()
    .customSanitizer((value) => Number(value)),
  body('categoryId')
    .optional({ values: 'null' })
    .isMongoId().withMessage('categoryId must be a valid id'),
  body('description')
    .optional({ values: 'null' })
    .isString().withMessage('Description must be text').bail()
    .trim()
    .isLength({ max: 200 }).withMessage('Description must be 200 characters or fewer')
    .customSanitizer((value) => value.replace(/[\u0000-\u001F\u007F]/g, '')),
  body('frequency')
    .optional()
    .isString().withMessage('Frequency must be text').bail()
    .isIn(FREQUENCIES).withMessage(`Frequency must be one of: ${FREQUENCIES.join(', ')}`),
  body('startDate')
    .optional()
    .isString().withMessage('startDate must be text').bail()
    .isDate(DATE_OPTS).withMessage('startDate must be a valid date in YYYY-MM-DD format'),
  body('nextDueDate')
    .optional()
    .isString().withMessage('nextDueDate must be text').bail()
    .isDate(DATE_OPTS).withMessage('nextDueDate must be a valid date in YYYY-MM-DD format'),
  body('endDate')
    .optional({ values: 'null' })
    .isString().withMessage('endDate must be text').bail()
    .isDate(DATE_OPTS).withMessage('endDate must be a valid date in YYYY-MM-DD format'),
  body('isActive')
    .optional()
    .isBoolean().withMessage('isActive must be a boolean')
    .toBoolean(),
];

const recurringIdRules = [
  param('id').isMongoId().withMessage('Invalid recurring schedule id'),
];

export {
  createRecurringRules,
  recurringIdRules,
  updateRecurringRules,
};

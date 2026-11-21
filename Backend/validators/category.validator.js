import { body, param } from 'express-validator';

const createCategoryRules = [
  body().custom((_, { req }) => Object.keys(req.body || {})
    .every((field) => ['name', 'type'].includes(field)))
    .withMessage('Only name and type can be provided'),
  body('name')
    .isString().withMessage('name is required').bail()
    .trim()
    .notEmpty().withMessage('name cannot be empty').bail()
    .isLength({ max: 60 }).withMessage('name must be 60 characters or fewer'),
  body('type')
    .optional()
    .isIn(['income', 'expense', 'both'])
    .withMessage('type must be income, expense, or both'),
];

const categoryIdRules = [
  param('categoryId').isMongoId().withMessage('categoryId must be a valid id'),
];

const updateCategoryRules = [
  body().custom((_, { req }) => {
    const keys = Object.keys(req.body || {});
    return keys.length > 0 && keys.every((field) => ['name', 'type'].includes(field));
  }).withMessage('Only name and type can be provided'),
  body('name')
    .optional()
    .isString().withMessage('name must be a string').bail()
    .trim()
    .notEmpty().withMessage('name cannot be empty').bail()
    .isLength({ max: 60 }).withMessage('name must be 60 characters or fewer'),
  body('type')
    .optional()
    .isIn(['income', 'expense', 'both'])
    .withMessage('type must be income, expense, or both'),
];

export { categoryIdRules, createCategoryRules, updateCategoryRules };

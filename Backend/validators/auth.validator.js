import { body } from 'express-validator';
import { validate } from './validate.js';

const registerRules = [
  body('email')
    .isString().withMessage('Email is required').bail()
    .trim()
    .isLength({ max: 254 }).withMessage('Email is too long').bail()
    .isEmail().withMessage('Enter a valid email address')
    .customSanitizer((v) => v.toLowerCase()),

  body('username')
    .isString().withMessage('Username is required').bail()
    .trim()
    .matches(/^[a-zA-Z0-9_]{3,30}$/)
    .withMessage('Username must be 3-30 characters: letters, numbers and underscores only')
    .customSanitizer((v) => v.toLowerCase()),

  body('password')
    .isString().withMessage('Password is required').bail()
    .isLength({ min: 8, max: 128 }).withMessage('Password must be 8-128 characters').bail()
    .custom((v) => Buffer.byteLength(v, 'utf8') <= 72) // bcrypt silently truncates past 72 bytes
    .withMessage('Password is too long (max 72 bytes)').bail()
    .isStrongPassword({ minLength: 8, minLowercase: 1, minUppercase: 1, minNumbers: 1, minSymbols: 0 })
    .withMessage('Password needs at least one lowercase letter, one uppercase letter and one number'),
];

const loginRules = [
  body('identifier')
    .isString().withMessage('Username or email is required').bail()
    .trim()
    .notEmpty().withMessage('Username or email is required')
    .isLength({ max: 254 }).withMessage('Invalid username or email')
    .customSanitizer((v) => v.toLowerCase()),

  body('password')
    .isString().withMessage('Password is required').bail()
    .notEmpty().withMessage('Password is required')
    .isLength({ max: 128 }).withMessage('Invalid password'), // cap length so bcrypt can't be used for DoS
];

const profileRules = [
  body().custom((_, { req }) => {
    const keys = Object.keys(req.body || {});
    return keys.length > 0 && keys.every((field) => ['name', 'email'].includes(field));
  }).withMessage('Only name and email can be provided'),
  body('name')
    .optional()
    .isString().withMessage('name must be a string').bail()
    .trim()
    .notEmpty().withMessage('name cannot be empty').bail()
    .isLength({ max: 80 }).withMessage('name must be 80 characters or fewer'),
  body('email')
    .optional()
    .isString().withMessage('email must be a string').bail()
    .trim()
    .isLength({ max: 254 }).withMessage('Email is too long').bail()
    .isEmail().withMessage('Enter a valid email address')
    .customSanitizer((value) => value.toLowerCase()),
];

const passwordChangeRules = [
  body().custom((_, { req }) => Object.keys(req.body || {})
    .every((field) => ['currentPassword', 'newPassword'].includes(field)))
    .withMessage('Only currentPassword and newPassword can be provided'),
  body('currentPassword')
    .isString().withMessage('Current password is required').bail()
    .notEmpty().withMessage('Current password is required')
    .isLength({ max: 128 }).withMessage('Invalid current password'),
  body('newPassword')
    .isString().withMessage('New password is required').bail()
    .isLength({ min: 8, max: 128 }).withMessage('Password must be 8-128 characters').bail()
    .custom((value) => Buffer.byteLength(value, 'utf8') <= 72)
    .withMessage('Password is too long (max 72 bytes)').bail()
    .isStrongPassword({ minLength: 8, minLowercase: 1, minUppercase: 1, minNumbers: 1, minSymbols: 0 })
    .withMessage('Password needs at least one lowercase letter, one uppercase letter and one number'),
];

const accountDeleteRules = [
  body().custom((_, { req }) => Object.keys(req.body || {}).every((field) => field === 'currentPassword'))
    .withMessage('Only currentPassword can be provided'),
  body('currentPassword')
    .isString().withMessage('Current password is required').bail()
    .notEmpty().withMessage('Current password is required')
    .isLength({ max: 128 }).withMessage('Invalid current password'),
];

export {
  accountDeleteRules,
  loginRules,
  passwordChangeRules,
  profileRules,
  registerRules,
  validate,
};
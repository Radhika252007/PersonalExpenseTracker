import express from 'express';
import authenticate from '../middlewares/authenticate.js';
import credentialLimiter from '../middlewares/authRateLimiter.js';
import {
  changePassword,
  login,
  logout,
  me,
  refresh,
  register,
  removeAccount,
  updateMe,
} from '../controllers/auth.controller.js';
import {
  accountDeleteRules,
  loginRules,
  passwordChangeRules,
  profileRules,
  registerRules,
  validate,
} from '../validators/auth.validator.js';

const router = express.Router();

router.post('/register', credentialLimiter, registerRules, validate, register);
router.post('/login', credentialLimiter, loginRules, validate, login);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.get('/me', authenticate, me);
router.patch('/me', authenticate, profileRules, validate, updateMe);
router.patch('/password', authenticate, passwordChangeRules, validate, changePassword);
router.delete('/me', authenticate, accountDeleteRules, validate, removeAccount);

export default router;

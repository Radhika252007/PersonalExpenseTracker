import express from 'express';
import authenticate from '../middlewares/authenticate.js';
import { get, update } from '../controllers/settings.controller.js';
import { validate } from '../validators/validate.js';
import { settingsRules } from '../validators/settings.validator.js';

const router = express.Router();

router.use(authenticate);
router.get('/', get);
router.patch('/', settingsRules, validate, update);

export default router;

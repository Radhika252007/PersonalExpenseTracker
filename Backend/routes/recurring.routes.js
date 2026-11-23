import express from 'express';
import authenticate from '../middlewares/authenticate.js';
import { create, list, remove, update } from '../controllers/recurring.controller.js';
import {
  createRecurringRules,
  recurringIdRules,
  updateRecurringRules,
} from '../validators/recurring.validator.js';
import { validate } from '../validators/validate.js';

const router = express.Router();

router.use(authenticate);
router.get('/', list);
router.post('/', createRecurringRules, validate, create);
router.patch('/:id', recurringIdRules, updateRecurringRules, validate, update);
router.delete('/:id', recurringIdRules, validate, remove);

export default router;

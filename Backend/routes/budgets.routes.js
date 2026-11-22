import express from 'express';
import authenticate from '../middlewares/authenticate.js';
import { list, upsert } from '../controllers/budgets.controller.js';
import { validate } from '../validators/validate.js';
import { monthYearRules } from '../validators/report.validator.js';
import { budgetCategoryIdRules, budgetUpdateRules } from '../validators/budget.validator.js';

const router = express.Router();

router.use(authenticate);
router.get('/', monthYearRules, validate, list);
router.put('/:categoryId', budgetCategoryIdRules, budgetUpdateRules, validate, upsert);

export default router;

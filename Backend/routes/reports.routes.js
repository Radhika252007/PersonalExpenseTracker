import express from 'express';
import authenticate from '../middlewares/authenticate.js';
import {
  byCategory,
  exportTransactions,
  monthlyTrend,
  summary,
} from '../controllers/reports.controller.js';
import { validate } from '../validators/validate.js';
import { dateRangeRules, monthYearRules, yearRules } from '../validators/report.validator.js';

const router = express.Router();

router.use(authenticate);
router.get('/summary', monthYearRules, validate, summary);
router.get('/by-category', dateRangeRules, validate, byCategory);
router.get('/monthly-trend', yearRules, validate, monthlyTrend);
router.get('/export', dateRangeRules, validate, exportTransactions);

export default router;

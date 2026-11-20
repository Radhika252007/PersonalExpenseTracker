import express from 'express';
import authenticate from '../middlewares/authenticate.js';
import { create, getOne, list, remove, update } from '../controllers/transactions.controller.js';
import {
  createTransactionRules,
  listTransactionRules,
  patchTransactionRules,
  transactionIdRules,
} from '../validators/transaction.validator.js';
import { validate } from '../validators/validate.js';

const router = express.Router();

router.use(authenticate);

router.get('/', listTransactionRules, validate, list);
router.patch('/:id', transactionIdRules, patchTransactionRules, validate, update);
router.delete('/:id', transactionIdRules, validate, remove);
router.get('/:id', transactionIdRules, validate, getOne);
router.post('/', createTransactionRules, validate, create);

export default router;
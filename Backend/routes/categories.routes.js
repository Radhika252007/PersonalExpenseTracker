import express from 'express';
import authenticate from '../middlewares/authenticate.js';
import { create, list, remove, update } from '../controllers/categories.controller.js';
import { validate } from '../validators/validate.js';
import {
  categoryIdRules,
  createCategoryRules,
  updateCategoryRules,
} from '../validators/category.validator.js';

const router = express.Router();

router.use(authenticate);
router.get('/', list);
router.post('/', createCategoryRules, validate, create);
router.patch('/:categoryId', categoryIdRules, updateCategoryRules, validate, update);
router.delete('/:categoryId', categoryIdRules, validate, remove);

export default router;

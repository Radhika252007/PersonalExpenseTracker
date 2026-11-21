import { matchedData } from 'express-validator';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../services/categories.service.js';

async function list(req, res) {
  res.json({ data: await listCategories(req.userId) });
}

async function create(req, res) {
  const values = matchedData(req, { locations: ['body'] });
  const category = await createCategory(req.userId, values);
  res.status(201).json({
    data: {
      id: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      type: category.type || 'both',
    },
  });
}

async function update(req, res) {
  const { categoryId } = matchedData(req, { locations: ['params'] });
  const values = matchedData(req, { locations: ['body'] });
  const category = await updateCategory(req.userId, categoryId, values);
  res.json({
    data: {
      id: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      type: category.type || 'both',
    },
  });
}

async function remove(req, res) {
  const { categoryId } = matchedData(req, { locations: ['params'] });
  await deleteCategory(req.userId, categoryId);
  res.sendStatus(204);
}

export { create, list, remove, update };

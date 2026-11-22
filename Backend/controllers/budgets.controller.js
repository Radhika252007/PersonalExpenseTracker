import { matchedData } from 'express-validator';
import { listBudgets, setBudget } from '../services/budgets.service.js';

async function list(req, res) {
  const period = matchedData(req, { locations: ['query'] });
  const data = await listBudgets(req.userId, period);
  res.json({ data });
}

async function upsert(req, res) {
  const { categoryId } = matchedData(req, { locations: ['params'] });
  const values = matchedData(req, { locations: ['body'] });
  const data = await setBudget(req.userId, categoryId, values);
  res.json({ data });
}

export { list, upsert };

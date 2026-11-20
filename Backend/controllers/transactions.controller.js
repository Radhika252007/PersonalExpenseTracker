import { matchedData } from 'express-validator';
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  listTransactions,
  updateTransaction,
} from '../services/transactions.service.js';

const toDto = (transaction) => ({
  id: transaction.id,
  type: transaction.type,
  amount: transaction.amount,
  categoryId: transaction.categoryId?.toString() ?? null,
  description: transaction.note,
  date: transaction.date.toISOString().slice(0, 10),
  createdAt: transaction.createdAt,
});

async function list(req, res) {
  const filters = matchedData(req, { locations: ['query'] });
  const result = await listTransactions(req.userId, filters);

  res.json({
    data: result.transactions.map(toDto),
    meta: {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: Math.ceil(result.total / result.limit),
    },
  });
}

async function getOne(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const transaction = await getTransaction(req.userId, id);
  res.json({ data: toDto(transaction) });
}

async function create(req, res) {
  const values = matchedData(req, { locations: ['body'] });
  const transaction = await createTransaction(req.userId, values);
  res.status(201)
    .location(`/api/transactions/${transaction.id}`)
    .json({ data: toDto(transaction) });
}

async function update(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  const values = matchedData(req, { locations: ['body'] });
  for (const field of ['categoryId', 'description']) {
    if (Object.hasOwn(req.body, field) && req.body[field] === null) values[field] = null;
  }
  const transaction = await updateTransaction(req.userId, id, values);
  res.json({ data: toDto(transaction) });
}

async function remove(req, res) {
  const { id } = matchedData(req, { locations: ['params'] });
  await deleteTransaction(req.userId, id);
  res.sendStatus(204);
}

export { create, getOne, list, remove, update };
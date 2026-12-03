import { apiClient } from './api'

export async function listTransactions(params) {
  const { data } = await apiClient.get('/transactions', { params })
  return data
}

export async function listAllTransactions() {
  const firstPage = await listTransactions({ page: 1, limit: 100 })
  const transactions = [...firstPage.data]

  for (let page = 2; page <= firstPage.meta.totalPages; page += 10) {
    const pages = await Promise.all(
      Array.from(
        { length: Math.min(10, firstPage.meta.totalPages - page + 1) },
        (_, index) => listTransactions({ page: page + index, limit: 100 }),
      ),
    )
    pages.forEach((result) => transactions.push(...result.data))
  }

  return transactions
}

export async function createTransaction(transaction) {
  const { data } = await apiClient.post('/transactions', transaction)
  return data.data
}

export async function updateTransaction(id, changes) {
  const { data } = await apiClient.patch(`/transactions/${id}`, changes)
  return data.data
}

export async function deleteTransaction(id) {
  await apiClient.delete(`/transactions/${id}`)
}

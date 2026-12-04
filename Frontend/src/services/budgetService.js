import { apiClient } from './api'

export async function getBudgets(params) {
  const { data } = await apiClient.get('/budgets', { params })
  return data.data
}

export async function saveBudget(categoryId, budget) {
  const { data } = await apiClient.put(`/budgets/${categoryId}`, budget)
  return data.data
}

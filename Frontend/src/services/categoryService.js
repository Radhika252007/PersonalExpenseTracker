import { apiClient } from './api'

export async function getCategories() {
  const { data } = await apiClient.get('/categories')
  return data.data
}

export async function createCategory(category, type = 'both') {
  const body = typeof category === 'string' ? { name: category, type } : category
  const { data } = await apiClient.post('/categories', body)
  return data.data
}

export async function updateCategory(id, changes) {
  const { data } = await apiClient.patch(`/categories/${id}`, changes)
  return data.data
}

export async function deleteCategory(id) {
  await apiClient.delete(`/categories/${id}`)
}

import { ACCESS_TOKEN_KEY, apiClient } from './api'

function saveAccessToken(accessToken) {
  sessionStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
}

export async function login(identifier, password) {
  const { data } = await apiClient.post('/auth/login', { identifier, password })
  saveAccessToken(data.accessToken)
  return data.user
}

export async function register({ email, username, password }) {
  const { data } = await apiClient.post('/auth/register', { email, username, password })
  saveAccessToken(data.accessToken)
  return data.user
}

export async function restoreSession() {
  const { data: refresh } = await apiClient.post('/auth/refresh')
  saveAccessToken(refresh.accessToken)
  const { data } = await apiClient.get('/auth/me')
  return data.user
}

export async function updateProfile(changes) {
  const { data } = await apiClient.patch('/auth/me', changes)
  return data.user
}

export async function changePassword(currentPassword, newPassword) {
  await apiClient.patch('/auth/password', { currentPassword, newPassword })
  sessionStorage.removeItem(ACCESS_TOKEN_KEY)
}

export async function deleteAccount(currentPassword) {
  await apiClient.delete('/auth/me', { data: { currentPassword } })
  sessionStorage.removeItem(ACCESS_TOKEN_KEY)
}

export async function logout() {
  try {
    await apiClient.post('/auth/logout')
  } finally {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY)
  }
}

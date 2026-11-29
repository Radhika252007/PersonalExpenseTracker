import axios from 'axios'

export const ACCESS_TOKEN_KEY = 'pennywise_access_token'

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
})

apiClient.interceptors.request.use((config) => {
  const token = sessionStorage.getItem(ACCESS_TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let refreshRequest

apiClient.interceptors.response.use(undefined, async (error) => {
  const request = error.config
  if (error.response?.data?.code !== 'TOKEN_EXPIRED' || !request || request._retry) {
    return Promise.reject(error)
  }

  request._retry = true
  try {
    refreshRequest ??= apiClient.post('/auth/refresh')
      .then(({ data }) => {
        sessionStorage.setItem(ACCESS_TOKEN_KEY, data.accessToken)
        return data.accessToken
      })
      .finally(() => { refreshRequest = null })

    const token = await refreshRequest
    request.headers.Authorization = `Bearer ${token}`
    return apiClient(request)
  } catch (refreshError) {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY)
    return Promise.reject(refreshError)
  }
})

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

export function setTokens(tokens) {
  localStorage.setItem('edu_access', tokens.access)
  localStorage.setItem('edu_refresh', tokens.refresh)
}

export function clearTokens() {
  localStorage.removeItem('edu_access')
  localStorage.removeItem('edu_refresh')
}

export function hasToken() {
  return Boolean(localStorage.getItem('edu_access'))
}

function readableError(body) {
  if (!body) return 'Не удалось выполнить запрос.'
  if (typeof body === 'string') return body
  if (body.detail) return body.detail
  return Object.entries(body).map(([key, value]) => {
    const text = Array.isArray(value) ? value.map((item) => typeof item === 'string' ? item : JSON.stringify(item)).join(', ') : typeof value === 'string' ? value : JSON.stringify(value)
    return `${key}: ${text}`
  }).join('\n') || 'Не удалось выполнить запрос.'
}

async function refreshAccessToken() {
  const refresh = localStorage.getItem('edu_refresh')
  if (!refresh) return false
  const response = await fetch(`${API_URL}/auth/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.access) {
    clearTokens()
    return false
  }
  localStorage.setItem('edu_access', data.access)
  if (data.refresh) localStorage.setItem('edu_refresh', data.refresh)
  return true
}

export async function api(path, options = {}) {
  const makeRequest = () => {
    const token = localStorage.getItem('edu_access')
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
    const headers = { ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
    if (token) headers.Authorization = `Bearer ${token}`
    return fetch(`${API_URL}${path}`, { ...options, headers })
  }

  let response = await makeRequest()
  if (response.status === 401 && !['/auth/token/', '/auth/refresh/', '/auth/register/'].includes(path)) {
    const refreshed = await refreshAccessToken().catch(() => false)
    if (refreshed) response = await makeRequest()
  }
  if (response.status === 204) return null
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(readableError(body))
  return body
}

export function listFrom(response) {
  return Array.isArray(response) ? response : (response?.results || [])
}

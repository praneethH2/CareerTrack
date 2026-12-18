import axios from 'axios'

export const TOKEN_STORAGE_KEY = 'careertrack.session.token'
export const USER_STORAGE_KEY = 'careertrack.session.user'
export const SESSION_EXPIRED_EVENT = 'careertrack:session-expired'

const isPublicAuthRequest = (url = '') => (
  /\/api\/auth\/(login|register)\/?$/.test(url)
)

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000',
  headers: {
    Accept: 'application/json',
  },
})

api.interceptors.request.use((config) => {
  if (!isPublicAuthRequest(config.url) && typeof window !== 'undefined') {
    const token = window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }

  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const config = error.config
    const hasBearerToken = Boolean(config?.headers?.Authorization)

    if (
      error.response?.status === 401 &&
      hasBearerToken &&
      !isPublicAuthRequest(config?.url) &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    }

    return Promise.reject(error)
  },
)

export const authApi = {
  async login(credentials) {
    const { data } = await api.post('/api/auth/login', credentials)
    return data
  },
  async register(details) {
    const { data } = await api.post('/api/auth/register', details)
    return data
  },
}

export const jobsApi = {
  async list(params = {}) {
    const { data } = await api.get('/api/jobs', { params })
    return data
  },
  async stats() {
    const { data } = await api.get('/api/jobs/stats')
    return data
  },
  async get(id) {
    const { data } = await api.get(`/api/jobs/${encodeURIComponent(id)}`)
    return data
  },
  async create(payload) {
    const { data } = await api.post('/api/jobs', payload)
    return data
  },
  async update(id, payload) {
    const { data } = await api.patch(`/api/jobs/${encodeURIComponent(id)}`, payload)
    return data
  },
  async remove(id) {
    await api.delete(`/api/jobs/${encodeURIComponent(id)}`)
  },
}

export default api

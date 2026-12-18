import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useNavigate } from 'react-router-dom'
import AuthContext from './AuthContextValue'
import {
  authApi,
  SESSION_EXPIRED_EVENT,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from '../services/api'

const readStoredUser = () => {
  const storedUser = window.sessionStorage.getItem(USER_STORAGE_KEY)
  if (!storedUser) {
    return null
  }

  try {
    return JSON.parse(storedUser)
  } catch {
    window.sessionStorage.removeItem(USER_STORAGE_KEY)
    return null
  }
}

export function AuthProvider({ children }) {
  const navigate = useNavigate()
  const [token, setToken] = useState(
    () => window.sessionStorage.getItem(TOKEN_STORAGE_KEY),
  )
  const [user, setUser] = useState(readStoredUser)

  const clearSession = useCallback(() => {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY)
    window.sessionStorage.removeItem(USER_STORAGE_KEY)
    setToken(null)
    setUser(null)
  }, [])

  useEffect(() => {
    const onSessionExpired = () => {
      clearSession()
      navigate('/login', {
        replace: true,
        state: { sessionExpired: true },
      })
    }

    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired)
  }, [clearSession, navigate])

  const establishSession = useCallback((response) => {
    if (!response?.token || !response?.user) {
      throw new Error('The server returned an incomplete authentication response.')
    }

    try {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, response.token)
      window.sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(response.user))
    } catch {
      throw new Error('Unable to save your session in this browser. Check your privacy settings and try again.')
    }
    setToken(response.token)
    setUser(response.user)
  }, [])

  const login = useCallback(async (credentials) => {
    const response = await authApi.login(credentials)
    establishSession(response)
    return response.user
  }, [establishSession])

  const register = useCallback(async (details) => {
    const response = await authApi.register(details)
    establishSession(response)
    return response.user
  }, [establishSession])

  const logout = useCallback(() => {
    clearSession()
    navigate('/login', { replace: true })
  }, [clearSession, navigate])

  const value = useMemo(() => ({
    user,
    isAuthenticated: Boolean(token),
    login,
    register,
    logout,
  }), [user, token, login, register, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}


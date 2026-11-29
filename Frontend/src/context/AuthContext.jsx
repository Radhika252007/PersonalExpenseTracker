import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import * as authService from '../services/authService'

const AuthContext = createContext(null)
let sessionRestore

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isInitializing, setIsInitializing] = useState(true)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    let active = true
    sessionRestore ??= authService.restoreSession().catch((error) => {
      if (error.response?.status !== 401) throw error
      return null
    })
    sessionRestore
      .then((currentUser) => { if (active) setUser(currentUser) })
      .catch((error) => { if (active) setAuthError(error.response?.data?.message || 'Unable to restore your session.') })
      .finally(() => { if (active) setIsInitializing(false) })

    return () => { active = false }
  }, [])

  const value = useMemo(() => ({
    user, isInitializing, authError,
    login: async (identifier, password) => {
      const currentUser = await authService.login(identifier, password)
      setAuthError('')
      setUser(currentUser)
    },
    register: async (details) => {
      const currentUser = await authService.register(details)
      setAuthError('')
      setUser(currentUser)
    },
    updateProfile: async (changes) => {
      const currentUser = await authService.updateProfile(changes)
      setUser(currentUser)
      return currentUser
    },
    changePassword: async (currentPassword, newPassword) => {
      await authService.changePassword(currentPassword, newPassword)
      setUser(null)
    },
    deleteAccount: async (currentPassword) => {
      await authService.deleteAccount(currentPassword)
      setUser(null)
    },
    logout: async () => {
      try {
        await authService.logout()
      } finally {
        setUser(null)
      }
    },
  }), [user, isInitializing, authError])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

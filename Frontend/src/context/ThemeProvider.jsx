import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from './AuthContext'
import { getSettings } from '../services/settingsService'
import ThemeContext from './themeContext'

const THEME_STORAGE_KEY = 'pennywise_theme'
const isThemeMode = (mode) => ['light', 'dark', 'system'].includes(mode)
const themeStorageKey = (userId) => userId ? `${THEME_STORAGE_KEY}:${userId}` : THEME_STORAGE_KEY
const readThemeMode = (userId) => {
  const mode = window.localStorage.getItem(themeStorageKey(userId))
  return isThemeMode(mode) ? mode : null
}
const saveThemeMode = (mode, userId) => {
  window.localStorage.setItem(THEME_STORAGE_KEY, mode)
  if (userId) window.localStorage.setItem(themeStorageKey(userId), mode)
}

const messageFromError = (error) => error.response?.data?.message
  || 'Unable to load your saved theme preference.'

export function ThemeProvider({ children }) {
  const { user } = useAuth()
  const requestId = useRef(0)
  const [themeState, setThemeState] = useState(() => ({
    userId: null,
    mode: readThemeMode() || 'system',
  }))
  const [errorState, setErrorState] = useState({ userId: null, message: '' })
  const themeMode = user?.id
    ? (themeState.userId === user.id ? themeState.mode : readThemeMode(user.id) || 'system')
    : (readThemeMode() || 'system')
  const themeError = user?.id && errorState.userId === user.id ? errorState.message : ''

  useEffect(() => {
    if (!user?.id) return undefined

    let active = true
    const currentRequestId = ++requestId.current
    getSettings()
      .then((settings) => {
        if (!active || currentRequestId !== requestId.current) return
        setThemeState({ userId: user.id, mode: settings.theme })
        saveThemeMode(settings.theme, user.id)
        setErrorState({ userId: user.id, message: '' })
      })
      .catch((error) => {
        if (active && currentRequestId === requestId.current) {
          setErrorState({ userId: user.id, message: messageFromError(error) })
        }
      })

    return () => { active = false }
  }, [user?.id])

  useLayoutEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)')
    const applyTheme = () => {
      const activeTheme = themeMode === 'system'
        ? (preference.matches ? 'dark' : 'light')
        : themeMode
      document.documentElement.dataset.theme = activeTheme
    }

    applyTheme()
    preference.addEventListener('change', applyTheme)
    return () => preference.removeEventListener('change', applyTheme)
  }, [themeMode])

  const updateThemeMode = useCallback((nextMode) => {
    requestId.current += 1
    setThemeState({ userId: user?.id, mode: nextMode })
    saveThemeMode(nextMode, user?.id)
    setErrorState({ userId: user?.id, message: '' })
  }, [user?.id])

  const value = useMemo(() => ({
    themeMode,
    setThemeMode: updateThemeMode,
    themeError,
  }), [themeMode, themeError, updateThemeMode])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

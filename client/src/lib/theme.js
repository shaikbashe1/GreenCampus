import { useSyncExternalStore } from 'react'

const listeners = new Set()
const read = () => document.documentElement.dataset.theme ?? 'light'

function setTheme(theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem('gc-theme', theme)
  } catch {
    // Private windows can refuse storage. The choice still applies until the page closes.
  }
  listeners.forEach((listener) => listener())
}

export function useTheme() {
  const theme = useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, read)
  return { theme, toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark') }
}

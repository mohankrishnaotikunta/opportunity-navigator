export type ThemeMode = 'system' | 'light' | 'dark'
export const THEME_KEY = 'opportunity-navigator:theme'

/** Pure: which theme is actually shown. */
export const resolveTheme = (mode: ThemeMode, systemPrefersDark: boolean): 'light' | 'dark' =>
  mode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : mode

export function readMode(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system'
  } catch {
    return 'system'
  }
}

export const systemPrefersDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches

/** Puts the resolved theme on <html>. The inline script in index.html does the same before first paint. */
export function applyTheme(mode: ThemeMode) {
  document.documentElement.classList.toggle('dark', resolveTheme(mode, systemPrefersDark()) === 'dark')
}

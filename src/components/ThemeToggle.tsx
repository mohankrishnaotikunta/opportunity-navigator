import { useEffect, useState } from 'react'
import { applyTheme, readMode, resolveTheme, systemPrefersDark, THEME_KEY, type ThemeMode } from '../lib/theme'

const Sun = () => (
  <svg aria-hidden viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
)
const Moon = () => (
  <svg aria-hidden viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
)

/**
 * Light/dark switch. Follows the system until the person chooses, then remembers the choice on this device
 * (a display preference, so "Reset demo data" leaves it alone). The knob stretches, then squashes as it lands.
 */
export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>(readMode)
  const [dark, setDark] = useState(() => resolveTheme(readMode(), systemPrefersDark()) === 'dark')
  const [anim, setAnim] = useState<'to-dark' | 'to-light' | undefined>()

  useEffect(() => {
    applyTheme(mode)
    if (mode !== 'system') return
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const on = () => { applyTheme('system'); setDark(mq.matches) }
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [mode])

  const toggle = () => {
    const next: ThemeMode = dark ? 'light' : 'dark'
    setAnim(dark ? 'to-light' : 'to-dark')
    setDark(!dark)
    setMode(next)
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
  }

  return (
    <button type="button" role="switch" aria-checked={dark} aria-label="Dark mode" title={dark ? 'Switch to light mode' : 'Switch to dark mode'} data-anim={anim} onClick={toggle} className="theme-switch">
      <span aria-hidden className="ts-bg ts-light" />
      <span aria-hidden className="ts-bg ts-dark"><i /><i /><i /></span>
      <span aria-hidden className="ts-knob">
        <span className="ts-icon ts-sun"><Sun /></span>
        <span className="ts-icon ts-moon"><Moon /></span>
      </span>
    </button>
  )
}

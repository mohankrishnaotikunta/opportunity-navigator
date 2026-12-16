import { useEffect, useState } from 'react'
import { applyTheme, readMode, THEME_KEY, type ThemeMode } from '../lib/theme'

const OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** Light, dark or follow the system. Saved on this device (it is a display preference, so "Reset demo data" leaves it alone). */
export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>(readMode)

  useEffect(() => {
    applyTheme(mode)
    try {
      localStorage.setItem(THEME_KEY, mode)
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
    if (mode !== 'system') return
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const on = () => applyTheme('system')
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [mode])

  return (
    <label className="flex items-center gap-1.5 text-xs text-slate-500">
      <span aria-hidden>{mode === 'dark' ? '🌙' : mode === 'light' ? '☀️' : '🖥️'}</span>
      <span className="sr-only">Theme</span>
      <select value={mode} onChange={(e) => setMode(e.target.value as ThemeMode)} aria-label="Theme" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium text-slate-800">
        {OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
}

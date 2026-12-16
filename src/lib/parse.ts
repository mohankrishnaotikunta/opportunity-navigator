import type { ParsedActivity } from './types'

/** "V5.7" -> { major: 5, minor: 7 }. Returns null when unparseable. */
export function parseVersion(v: string): { major: number; minor: number } | null {
  const m = /v?\s*(\d+)(?:\.(\d+))?/i.exec(v)
  if (!m) return null
  return { major: Number(m[1]), minor: m[2] ? Number(m[2]) : 0 }
}

/** Turns the free-text "Recent activity" column into structured signals. */
export function parseActivity(text: string): ParsedActivity {
  const t = text.toLowerCase()

  let ageDays: number | null = null
  if (/yesterday/.test(t)) ageDays = 1
  else if (/today/.test(t)) ageDays = 0
  else {
    const ago = /(\d+)\s+days?\s+ago/.exec(t)
    if (ago) ageDays = Number(ago[1])
  }

  const renewal = /renewal due in (\d+)\s+days?/.exec(t)
  if (renewal) return { kind: 'renewal-due', ageDays, daysUntilRenewal: Number(renewal[1]) }
  if (/upgrade page/.test(t)) return { kind: 'upgrade-page', ageDays, daysUntilRenewal: null }
  if (/trial/.test(t)) return { kind: 'trial-download', ageDays, daysUntilRenewal: null }
  if (/technical assistance|support/.test(t)) return { kind: 'support-request', ageDays, daysUntilRenewal: null }
  if (/documentation|docs/.test(t)) return { kind: 'docs-download', ageDays, daysUntilRenewal: null }
  return { kind: 'none', ageDays: null, daysUntilRenewal: null }
}

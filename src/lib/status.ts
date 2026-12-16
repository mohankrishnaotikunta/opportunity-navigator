import { DELAYED_AFTER_DAYS, FOLLOW_UP_SOON_DAYS } from './constants'
import { escalationDisplayStatus } from './escalation'
import type { EngagementStatus, Escalation, HistoryEntry } from './types'

const DAY = 86_400_000
const startOfDay = (t: number) => {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
/** yyyy-mm-dd -> local midnight. */
const parseDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d).getTime()
}

/** Entries that represent real contact work (reassigning, opening a quote form or jotting a note is not outreach). */
export const isTouch = (e: HistoryEntry) => e.type !== 'Reassigned' && e.type !== 'Quote opened' && e.type !== 'Note added' && !e.escalationId

export function deriveStatus(
  history: HistoryEntry[],
  assignedAt: string,
  now: number,
  activeEscalation?: Escalation,
): EngagementStatus {
  // An open escalation wins: Escalated, or Delayed when the lead has not responded within 2 days.
  const esc = escalationDisplayStatus(activeEscalation, now)
  if (esc) return esc
  const touches = history.filter(isTouch).sort((a, b) => a.at.localeCompare(b.at))
  const last = touches[touches.length - 1]

  if (!last) {
    const idleDays = (now - new Date(assignedAt).getTime()) / DAY
    return idleDays > DELAYED_AFTER_DAYS ? 'Delayed' : 'To approach'
  }
  if (last.type === 'Won' || last.type === 'Not interested') return 'Closed / Won'

  if (last.followUpDate) {
    const days = (parseDate(last.followUpDate) - startOfDay(now)) / DAY
    if (days < 0) return 'Delayed'
    if (days <= FOLLOW_UP_SOON_DAYS) return 'Follow-up due'
  }
  return 'Approached'
}

export function daysSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((startOfDay(now) - startOfDay(new Date(iso).getTime())) / DAY))
}

export function lastTouch(history: HistoryEntry[]): HistoryEntry | undefined {
  return history.filter(isTouch).sort((a, b) => b.at.localeCompare(a.at))[0]
}

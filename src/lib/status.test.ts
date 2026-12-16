import { describe, expect, it } from 'vitest'
import { deriveStatus } from './status'
import type { HistoryEntry } from './types'

const DAY = 86_400_000
const now = new Date(2026, 5, 15, 12).getTime()
const iso = (d: number) => new Date(now - d * DAY).toISOString()
const dateStr = (offset: number) => {
  const d = new Date(now + offset * DAY)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const e = (type: HistoryEntry['type'], daysAgo: number, followUp?: number): HistoryEntry => ({
  id: Math.random().toString(),
  customerId: 'x',
  staffId: 's',
  type,
  note: '',
  at: iso(daysAgo),
  followUpDate: followUp === undefined ? undefined : dateStr(followUp),
})

describe('deriveStatus', () => {
  it('To approach when untouched for 7 days or less', () => {
    expect(deriveStatus([], iso(7), now)).toBe('To approach')
  })
  it('Delayed when untouched for more than 7 days', () => {
    expect(deriveStatus([], iso(8), now)).toBe('Delayed')
  })
  it('Approached after outreach with no follow-up', () => {
    expect(deriveStatus([e('Called', 1)], iso(5), now)).toBe('Approached')
  })
  it('Follow-up due when the date is today or soon', () => {
    expect(deriveStatus([e('Called', 1, 0)], iso(5), now)).toBe('Follow-up due')
    expect(deriveStatus([e('Called', 1, 2)], iso(5), now)).toBe('Follow-up due')
  })
  it('Approached when the follow-up is far away', () => {
    expect(deriveStatus([e('Called', 1, 5)], iso(5), now)).toBe('Approached')
  })
  it('Delayed when the follow-up date has passed', () => {
    expect(deriveStatus([e('Called', 5, -1)], iso(9), now)).toBe('Delayed')
  })
  it('Closed when won or not interested', () => {
    expect(deriveStatus([e('Called', 3), e('Won', 1)], iso(9), now)).toBe('Closed / Won')
    expect(deriveStatus([e('Not interested', 1)], iso(9), now)).toBe('Closed / Won')
  })
  it('ignores reassignments and quote-opened entries as touches', () => {
    expect(deriveStatus([e('Reassigned', 1), e('Quote opened', 1)], iso(2), now)).toBe('To approach')
  })
  it('uses the latest outreach entry', () => {
    expect(deriveStatus([e('Called', 6, -3), e('Called', 1)], iso(9), now)).toBe('Approached')
  })
})

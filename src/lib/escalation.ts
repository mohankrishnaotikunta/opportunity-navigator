import { ESCALATION_RESPONSE_DAYS } from './constants'
import type { Escalation, EscalationStatus } from './types'

const DAY = 86_400_000

export type EscalationAction = 'accept' | 'sendBack' | 'resolve'

/** Pending or Accepted: the customer is currently with the lead. */
export const isActive = (e: Escalation) => e.status === 'Pending' || e.status === 'Accepted'

export const activeEscalation = (list: Escalation[], customerId: string): Escalation | undefined =>
  list.find((e) => e.customerId === customerId && isActive(e))

export const ageDays = (e: Escalation, now: number) => (now - new Date(e.at).getTime()) / DAY

/** Pending with no response for more than 2 days. */
export const isUnanswered = (e: Escalation, now: number) =>
  e.status === 'Pending' && ageDays(e, now) > ESCALATION_RESPONSE_DAYS

/** Status a customer shows while escalated: Escalated, or Delayed when the lead has not responded in time. */
export function escalationDisplayStatus(e: Escalation | undefined, now: number): 'Escalated' | 'Delayed' | null {
  if (!e || !isActive(e)) return null
  return isUnanswered(e, now) ? 'Delayed' : 'Escalated'
}

const NEXT: Record<EscalationAction, { from: EscalationStatus[]; to: EscalationStatus; needsNote: boolean }> = {
  accept: { from: ['Pending'], to: 'Accepted', needsNote: false },
  sendBack: { from: ['Pending', 'Accepted'], to: 'Sent back', needsNote: true },
  resolve: { from: ['Pending', 'Accepted'], to: 'Resolved', needsNote: true },
}

/** Returns the updated escalation, or null when the move is not allowed or a required note is missing. */
export function respond(e: Escalation, action: EscalationAction, byId: string, note: string, now: number): Escalation | null {
  const rule = NEXT[action]
  const trimmed = note.trim()
  if (!rule.from.includes(e.status)) return null
  if (rule.needsNote && !trimmed) return null
  return {
    ...e,
    status: rule.to,
    respondedAt: new Date(now).toISOString(),
    respondedBy: byId,
    responseNote: trimmed || e.responseNote,
  }
}

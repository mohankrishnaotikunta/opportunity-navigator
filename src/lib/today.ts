import { RENEWAL_WINDOW_DAYS } from './constants'
import { shortName } from './copy'
import { isUnanswered } from './escalation'
import { isTouch } from './status'
import type { Analysis, EngagementStatus, Escalation, HistoryEntry, OpportunityType, Priority } from './types'

export const MAX_TASKS = 7

export type TaskKind = 'escalation' | 'chase' | 'waiting' | 'mention' | 'deadline' | 'followup' | 'delayed' | 'priority'

/** Added to the priority score so urgent kinds of work float up. */
const BONUS: Record<TaskKind, number> = { escalation: 100, chase: 60, waiting: 0, mention: 35, deadline: 25, followup: 20, delayed: 15, priority: 0 }

const MINUTES_BY_TYPE: Record<OpportunityType, number> = {
  'Upgrade Lead': 10, Renewal: 15, 'Support-to-Sale': 15, 'Cross-sell': 10, 'Win-back': 10, 'Migrate off EOL': 15, Nurture: 5,
}
const MINUTES_BY_KIND: Partial<Record<TaskKind, number>> = { escalation: 10, chase: 5, mention: 3, followup: 10, delayed: 10 }

export interface TaskRow {
  analysis: Analysis
  status: EngagementStatus
  /** The rep the customer is assigned to. */
  repId: string
  history: HistoryEntry[]
  /** The open escalation, if any. */
  escalation?: Escalation
}

/** An unread message that mentions the user. */
export interface MentionItem {
  id: string
  /** 'team' or a customer id. */
  threadId: string
  fromName: string
  text: string
  at: string
}

export interface Task {
  id: string
  kind: TaskKind
  customerId?: string
  threadId?: string
  /** One line: what to do. */
  action: string
  /** Plain words: why today. */
  reason: string
  minutes: number
  priority: Priority | null
  score: number
  status: EngagementStatus | null
  /** log: the quick-log form. read: mark the message read. none: handled elsewhere (escalations). */
  doneMode: 'log' | 'read' | 'none'
  /** The customer has an open escalation. */
  escalated: boolean
}

export interface TaskInput {
  rows: TaskRow[]
  userId: string
  /** mine: customers assigned to the user, plus escalations they raised. all: everyone's. */
  scope: 'mine' | 'all'
  now: number
  mentions: MentionItem[]
  nameOf: (staffId: string) => string
  /** plan: what to do today (no waiting items). all: also items that are only waiting on someone. Not capped. */
  mode?: 'plan' | 'all'
  cap?: number
}

const sameDay = (iso: string, now: number) => new Date(iso).toDateString() === new Date(now).toDateString()

/** Outreach the user logged today. Those customers are done for the day. */
export const doneToday = (history: HistoryEntry[], userId: string, now: number) =>
  history.filter((e) => isTouch(e) && e.staffId === userId && sameDay(e.at, now)).sort((a, b) => b.at.localeCompare(a.at))

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const prettyDate = (d: string) => {
  const [, m, day] = d.split('-').map(Number)
  return `${day} ${MONTHS[m - 1]}`
}

/** "Call Atlas Manufacturing about their V5 upgrade": the one-line action for a customer. */
export function todayAction(a: Analysis): string {
  const c = a.customer
  switch (a.opportunityType) {
    case 'Upgrade Lead': return `Call ${c.name} about their ${c.version} upgrade`
    case 'Renewal': return `Call ${c.name} about their renewal`
    case 'Support-to-Sale': return `Call ${c.name} back about their support request`
    case 'Cross-sell': return `Follow up with ${c.name} on their trial`
    case 'Win-back': return `Get back in touch with ${c.name}`
    case 'Migrate off EOL': return `Talk to ${c.name} about moving off ${c.product}`
    default: return `Send ${c.name} a helpful resource`
  }
}

/** The reason in plain words, taken from what the customer did. */
export function plainReason(a: Analysis): string {
  const { kind, ageDays, daysUntilRenewal } = a.parsed
  switch (kind) {
    case 'upgrade-page': return `Visited the upgrade page ${ageDays === 1 ? 'yesterday' : ageDays === 0 ? 'today' : 'recently'}`
    case 'support-request': return 'Asked for technical help'
    case 'trial-download': return 'Downloaded a trial of another product'
    case 'renewal-due': return `Renewal is due in ${daysUntilRenewal} days`
    case 'docs-download': return 'Downloaded documentation'
    default: return a.maintenanceGap ? 'No recent activity, and their maintenance has lapsed' : 'No recent activity'
  }
}

const renewalSoon = (a: Analysis) => a.parsed.daysUntilRenewal !== null && a.parsed.daysUntilRenewal <= RENEWAL_WINDOW_DAYS

function customerTask(r: TaskRow, now: number): Task | null {
  const a = r.analysis
  const name = a.customer.name
  const last = [...r.history].filter(isTouch).sort((x, y) => y.at.localeCompare(x.at))[0]
  const base = { customerId: a.customer.id, priority: a.priority, status: r.status, doneMode: 'log' as const, escalated: false }
  const make = (kind: TaskKind, action: string, reason: string, minutes: number): Task => ({
    ...base, id: `${kind}:${a.customer.id}`, kind, action, reason, minutes, score: a.scores.overall + BONUS[kind],
  })

  if (renewalSoon(a)) return make('deadline', todayAction(a), plainReason(a), MINUTES_BY_TYPE[a.opportunityType])
  if (r.status === 'Follow-up due') {
    const when = last?.followUpDate ? ` (planned for ${prettyDate(last.followUpDate)})` : ''
    return make('followup', `Follow up with ${name}`, `Your follow-up is due${when}`, MINUTES_BY_KIND.followup!)
  }
  if (r.status === 'Delayed') {
    const overdue = !!last?.followUpDate && new Date(last.followUpDate).getTime() < now
    return make('delayed', `Catch up with ${name}`, overdue ? 'The follow-up date has passed' : 'Nobody has contacted them for over a week', MINUTES_BY_KIND.delayed!)
  }
  if (r.status === 'To approach' && a.priority !== 'Low') return make('priority', todayAction(a), plainReason(a), MINUTES_BY_TYPE[a.opportunityType])
  return null
}

function escalationTask(r: TaskRow, e: Escalation, userId: string, now: number, nameOf: TaskInput['nameOf']): Task | null {
  const a = r.analysis
  const name = a.customer.name
  const base = { customerId: a.customer.id, priority: a.priority, status: r.status, escalated: true }
  if (e.leadId === userId)
    return {
      ...base, id: `escalation:${a.customer.id}`, kind: 'escalation', action: `Respond to the escalation on ${name}`,
      reason: `${nameOf(e.raisedBy)} asked for help: ${e.reason}${e.urgency === 'Urgent' ? ' (urgent)' : ''}`,
      minutes: MINUTES_BY_KIND.escalation!, score: a.scores.overall + BONUS.escalation + (e.urgency === 'Urgent' ? 10 : 0), doneMode: 'none',
    }
  if (e.raisedBy === userId) {
    const late = isUnanswered(e, now)
    return {
      ...base, id: `${late ? 'chase' : 'waiting'}:${a.customer.id}`, kind: late ? 'chase' : 'waiting',
      action: late ? `Chase ${nameOf(e.leadId)} about ${name}` : `Waiting on ${nameOf(e.leadId)} for ${name}`,
      reason: late ? 'No reply from the lead for over 2 days' : e.reason,
      minutes: late ? MINUTES_BY_KIND.chase! : 0, score: a.scores.overall + BONUS[late ? 'chase' : 'waiting'], doneMode: 'none',
    }
  }
  return null
}

export interface TaskResult {
  tasks: Task[]
  /** How many tasks qualify before the cap. */
  total: number
  /** Distinct customers that need the user today (before the cap). */
  customers: number
}

/**
 * Today's tasks, from priority, status, follow-up dates, deadlines, unanswered escalations and unread @mentions.
 * One task per customer (the most urgent reason), highest first, capped at 7 in plan mode.
 */
export function generateTasks(input: TaskInput): TaskResult {
  const { rows, userId, scope, now, mentions, nameOf } = input
  const mode = input.mode ?? 'plan'
  const tasks: Task[] = []

  for (const r of rows) {
    const mine = r.repId === userId
    const raisedByMe = r.escalation?.raisedBy === userId
    if (scope === 'mine' && !mine && !raisedByMe) continue
    if (r.status === 'Closed / Won') continue
    if (doneToday(r.history, userId, now).length) continue // already handled today
    const t = r.escalation ? escalationTask(r, r.escalation, userId, now, nameOf) : customerTask(r, now)
    if (t && (mode === 'all' || t.kind !== 'waiting')) tasks.push(t)
  }

  // Unread @mentions: fold into an existing customer task, or add a reply task.
  const seen = new Set<string>()
  for (const m of mentions) {
    if (seen.has(m.threadId)) continue
    seen.add(m.threadId)
    const existing = m.threadId !== 'team' ? tasks.find((t) => t.customerId === m.threadId) : undefined
    if (existing) {
      existing.reason += `. You also have a new message about this customer`
      existing.score += BONUS.mention / 5
      continue
    }
    const row = rows.find((r) => r.analysis.customer.id === m.threadId)
    tasks.push({
      id: `mention:${m.threadId}`, kind: 'mention', customerId: row?.analysis.customer.id, threadId: m.threadId,
      action: row ? `Reply to ${m.fromName} about ${shortName(row.analysis.customer.name)}` : `Reply to ${m.fromName} in the Team channel`,
      reason: m.text.length > 90 ? `${m.text.slice(0, 89)}…` : m.text,
      minutes: MINUTES_BY_KIND.mention!, priority: null, score: BONUS.mention, status: null, doneMode: 'read', escalated: false,
    })
  }

  tasks.sort((a, b) => b.score - a.score || a.action.localeCompare(b.action))
  const real = tasks.filter((t) => t.kind !== 'waiting')
  const result = {
    total: real.length,
    customers: new Set(real.filter((t) => t.customerId).map((t) => t.customerId)).size,
  }
  return { tasks: mode === 'plan' ? tasks.slice(0, input.cap ?? MAX_TASKS) : tasks, ...result }
}

// ---------- summary lines ----------
/** One short sentence about what a customer just did, or null when there is nothing notable. */
export function headline(a: Analysis): string | null {
  const n = shortName(a.customer.name)
  const { kind, ageDays, daysUntilRenewal } = a.parsed
  switch (kind) {
    case 'upgrade-page': return `${n} visited the ${a.customer.product} upgrade page ${ageDays === 1 ? 'yesterday' : ageDays === 0 ? 'today' : 'recently'}`
    case 'support-request': return `${n} asked for technical help`
    case 'trial-download': return `${n} downloaded a trial`
    case 'renewal-due': return `${n} renews in ${daysUntilRenewal} days`
    default: return null
  }
}

/** "Atlas visited the upgrade page yesterday. Apex renews in 30 days." Picks the top customers by priority. */
export function changeSummary(analyses: Analysis[], max = 2): string {
  const lines = [...analyses]
    .sort((a, b) => b.scores.overall - a.scores.overall || Number(b.parsed.daysUntilRenewal !== null) - Number(a.parsed.daysUntilRenewal !== null))
    .map(headline)
    .filter((x): x is string => !!x)
    .slice(0, max)
  return lines.length ? `${lines.join('. ')}.` : 'Nothing new has come in from customers.'
}

export const greeting = (now: number) => {
  const h = new Date(now).getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export const needLine = (name: string, count: number, now: number) =>
  `${greeting(now)}, ${name}. ${count === 0 ? 'You are all caught up.' : `${count} customer${count === 1 ? ' needs' : 's need'} you today.`}`

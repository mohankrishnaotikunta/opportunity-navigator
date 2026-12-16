import type { Assignment, Customer, ImportRecord, Escalation, HistoryEntry, Idea, IdeaEvent, Message, Staff, Weights } from './types'
import { TEAM_THREAD } from './constants'
import type { LastRead } from './messaging'
import { DEFAULT_WEIGHTS } from './constants'

/** Exactly the data in the PDF. */
export const SEED_CUSTOMERS: Customer[] = [
  { id: 'atlas', name: 'Atlas Manufacturing', product: 'TOP Server', version: 'V5', maintenance: 'Inactive', recentActivity: 'Visited upgrade page yesterday', licenses: 12 },
  { id: 'summit', name: 'Summit Energy', product: 'OPC Router', version: 'V5.7', maintenance: 'Active', recentActivity: 'Downloaded documentation', licenses: 4 },
  { id: 'blueridge', name: 'Blue Ridge Packaging', product: 'OPC Data Logger', version: 'V3', maintenance: 'Inactive', recentActivity: 'No recent activity', licenses: 8 },
  { id: 'horizon', name: 'Horizon Foods', product: 'TOP Server', version: 'V6', maintenance: 'Inactive', recentActivity: 'Requested technical assistance', licenses: 23 },
  { id: 'apex', name: 'Apex Pharmaceuticals', product: 'OPC Router', version: 'V5.6', maintenance: 'Active', recentActivity: 'Renewal due in 30 days', licenses: 6 },
  { id: 'meridian', name: 'Meridian Automotive', product: 'TOP Server', version: 'V7', maintenance: 'Active', recentActivity: 'Downloaded a trial of another product', licenses: 15 },
  { id: 'evergreen', name: 'Evergreen Utilities', product: 'TOP Server', version: 'V5', maintenance: 'Inactive', recentActivity: 'No recent activity', licenses: 35 },
]

/** Demo staff (the only data beyond the PDF, together with action history). */
export const STAFF: Staff[] = [
  { id: 'priya', name: 'Priya Nair', role: 'Sales Rep', initials: 'PN', color: '#0f766e' },
  { id: 'marcus', name: 'Marcus Webb', role: 'Sales Rep', initials: 'MW', color: '#7c3aed' },
  { id: 'elena', name: 'Elena Rossi', role: 'Sales Rep', initials: 'ER', color: '#be185d' },
  { id: 'jordan', name: 'Jordan Blake', role: 'Account Manager', initials: 'JB', color: '#0369a1' },
  { id: 'dana', name: 'Dana Okafor', role: 'Sales Manager', initials: 'DO', color: '#4338ca' },
  { id: 'sam', name: 'Sam Whitfield', role: 'Read-only (Exec)', initials: 'SW', color: '#475569' },
]

export interface PersistedState {
  version: 1
  currentUserId: string
  weights: Weights
  assignments: Record<string, Assignment>
  /** Append-only. */
  history: HistoryEntry[]
  /** Simulated team chat. Local to this browser. */
  messages: Message[]
  /** Escalations, newest last. */
  escalations: Escalation[]
  /** Per user, per thread: when they last read it. */
  reads: Record<string, LastRead>
  /** Idea drop box. */
  ideas: Idea[]
  /** Append-only log of idea submissions, status changes and decisions. */
  ideaLog: IdeaEvent[]
  /** Per user, per idea: when they last saw a status change. */
  ideaSeen: Record<string, Record<string, string>>
  /** The customers shown. Starts as the 7 from the PDF; imports add to it. */
  customers: Customer[]
  /** Customer-data imports, newest last. */
  imports: ImportRecord[]
}

const DAY = 86_400_000
const ago = (now: number, days: number) => new Date(now - days * DAY).toISOString()
const dateOnly = (now: number, offsetDays: number) => new Date(now + offsetDays * DAY).toISOString().slice(0, 10)

export function createSeedState(now = Date.now()): PersistedState {
  const reps: Record<string, [string, number]> = {
    atlas: ['priya', 1],
    summit: ['marcus', 8],
    blueridge: ['elena', 9], // untouched for 9 days -> Delayed
    horizon: ['marcus', 4],
    apex: ['priya', 3],
    meridian: ['elena', 2],
    evergreen: ['jordan', 14],
  }
  const assignments: Record<string, Assignment> = {}
  for (const [id, [repId, days]] of Object.entries(reps)) assignments[id] = { repId, assignedAt: ago(now, days) }

  const h = (id: string, customerId: string, staffId: string, type: HistoryEntry['type'], note: string, daysAgo: number, followUpOffset?: number): HistoryEntry => ({
    id,
    customerId,
    staffId,
    type,
    note,
    at: ago(now, daysAgo),
    followUpDate: followUpOffset === undefined ? undefined : dateOnly(now, followUpOffset),
  })

  const history: HistoryEntry[] = [
    h('seed-1', 'evergreen', 'jordan', 'Emailed', 'Sent a maintenance reinstatement overview. No reply yet.', 12),
    h('seed-2', 'evergreen', 'jordan', 'Left voicemail', 'Left a voicemail for the plant engineer. Promised a follow-up call.', 6, -3),
    h('seed-3', 'horizon', 'marcus', 'Called', 'Spoke with their controls engineer about the support issue. They want to see upgrade options.', 1, 1),
    h('seed-4', 'summit', 'marcus', 'Emailed', 'Shared the OPC Router integration guide they asked about.', 6),
  ]
  return {
    version: 1,
    currentUserId: 'priya',
    weights: { ...DEFAULT_WEIGHTS },
    assignments,
    history,
    messages: createSeedMessages(now),
    escalations: [],
    reads: {},
    ...createSeedIdeas(now),
    ideaSeen: {},
    customers: SEED_CUSTOMERS.map((c) => ({ ...c })),
    imports: [],
  }
}

/** A few realistic messages so the chat is not empty. They only reference facts already in the data. */
export function createSeedMessages(now = Date.now()): Message[] {
  const m = (id: string, threadId: string, senderId: string, text: string, daysAgo: number, mentions: string[] = []): Message => ({
    id: `msg-seed-${id}`,
    threadId,
    senderId,
    text,
    at: ago(now, daysAgo),
    mentions,
  })
  return [
    m('1', TEAM_THREAD, 'dana', 'Reminder: log every call and set a follow-up date. Accounts untouched for 7 days show up as Delayed.', 2.2),
    m('2', TEAM_THREAD, 'marcus', 'Horizon asked for technical help. Calling back today. @Jordan do you have the upgrade path notes for TOP Server V6?', 1.4, ['jordan']),
    m('3', TEAM_THREAD, 'jordan', '@Marcus yes, I will post them in the Horizon thread.', 1.3, ['marcus']),
    m('4', 'atlas', 'priya', 'They visited the upgrade page yesterday and have no maintenance. Calling today. @lead heads-up, this is our top scored lead.', 0.5, ['dana']),
    m('5', 'horizon', 'marcus', 'Spoke with their controls engineer. They want to see upgrade options. Follow-up is tomorrow.', 1),
    m('6', 'horizon', 'jordan', 'Tip: fix the support issue first, then raise maintenance and the V7 upgrade.', 0.9, []),
    m('7', 'evergreen', 'jordan', 'Voicemail left. The follow-up date has passed, so I will try again today.', 0.6),
  ]
}

/** Three sample ideas, clearly marked as sample data in the UI. */
export function createSeedIdeas(now = Date.now()): { ideas: Idea[]; ideaLog: IdeaEvent[] } {
  const base = (id: string, authorId: string, daysAgo: number, anonymous = false) => ({ id, authorId, anonymous, at: ago(now, daysAgo), comments: [], sample: true as const })
  const ideas: Idea[] = [
    {
      ...base('idea-seed-1', 'priya', 3),
      problem: 'Renewals can sneak up on us. We often only notice a renewal when it is already about 30 days away.',
      solution: 'Add a one-click renewal reminder 60 days out, so the rep can start the conversation early.',
      category: 'Tool or app improvement',
      impact: 'High',
      status: 'New',
      votes: ['marcus', 'jordan'],
      comments: [{ id: 'idea-seed-1-c1', staffId: 'jordan', text: 'This would also help with budget timing on the customer side.', at: ago(now, 2.5) }],
    },
    {
      ...base('idea-seed-2', 'marcus', 2),
      problem: 'The weekly summary does not show which customers are still on end-of-life products.',
      solution: 'Show which customers are still on EOL products in the weekly summary.',
      category: 'Process',
      impact: 'Medium',
      customerId: 'blueridge',
      status: 'New',
      votes: ['priya'],
    },
    {
      ...base('idea-seed-3', 'elena', 4, true),
      problem: 'It is unclear how much discount a rep may offer before asking the lead for approval.',
      solution: 'Publish a simple discount guide so reps know when they need to ask the lead.',
      category: 'Product or pricing',
      impact: 'Medium',
      status: 'Under review',
      statusChangedAt: ago(now, 1),
      statusChangedBy: 'dana',
      votes: ['priya', 'marcus', 'jordan'],
    },
  ]
  const ideaLog: IdeaEvent[] = [
    ...ideas.map((i) => ({ id: `${i.id}-submitted`, ideaId: i.id, staffId: i.authorId, type: 'Idea submitted' as const, note: '', at: i.at, anonymous: i.anonymous })),
    { id: 'idea-seed-3-review', ideaId: 'idea-seed-3', staffId: 'dana', type: 'Idea status changed', note: 'New → Under review', at: ago(now, 1) },
  ]
  return { ideas, ideaLog }
}

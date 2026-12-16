import { describe, expect, it } from 'vitest'
import { changeSummary, doneToday, generateTasks, greeting, headline, MAX_TASKS, needLine, plainReason, todayAction, type MentionItem, type TaskRow } from './today'
import { parseRoute } from './routes'
import { createSeedState, SEED_CUSTOMERS, STAFF } from './seed'
import { analyzeCustomer } from './scoring'
import { deriveStatus } from './status'
import type { Escalation, HistoryEntry } from './types'

const NOW = new Date(2026, 5, 15, 10, 30).getTime()
const DAY = 86_400_000
const seed = createSeedState(NOW)
const nameOf = (id: string) => STAFF.find((s) => s.id === id)!.name

const buildRows = (extraHistory: HistoryEntry[] = [], escalations: Escalation[] = []): TaskRow[] =>
  SEED_CUSTOMERS.map((c) => {
    const history = [...seed.history, ...extraHistory].filter((h) => h.customerId === c.id)
    const escalation = escalations.find((e) => e.customerId === c.id && (e.status === 'Pending' || e.status === 'Accepted'))
    const assignment = escalation ? { repId: escalation.leadId, assignedAt: escalation.at } : seed.assignments[c.id]
    return { analysis: analyzeCustomer(c), status: deriveStatus(history, assignment.assignedAt, NOW, escalation), repId: assignment.repId, history, escalation }
  })

const plan = (userId: string, over: Partial<Parameters<typeof generateTasks>[0]> = {}) =>
  generateTasks({ rows: buildRows(), userId, scope: userId === 'dana' ? 'all' : 'mine', now: NOW, mentions: [], nameOf, ...over })
const names = (r: ReturnType<typeof generateTasks>) => r.tasks.map((t) => t.customerId)

const entry = (customerId: string, staffId: string, type: HistoryEntry['type'], ago = 0): HistoryEntry => ({
  id: `${customerId}${type}${ago}`, customerId, staffId, type, note: '', at: new Date(NOW - ago * 3_600_000).toISOString(),
})
const esc = (over: Partial<Escalation> = {}): Escalation => ({
  id: 'e1', customerId: 'atlas', raisedBy: 'priya', originalRepId: 'priya', leadId: 'dana', reason: 'Needs pricing approval',
  urgency: 'Normal', note: 'n', at: new Date(NOW - DAY).toISOString(), status: 'Pending', ...over,
})

describe('plain language', () => {
  it('writes one-line actions', () => {
    expect(todayAction(analyzeCustomer(SEED_CUSTOMERS[0]))).toBe('Call Atlas Manufacturing about their V5 upgrade')
  })
  it('explains in plain words, without jargon', () => {
    const r = (id: string) => plainReason(analyzeCustomer(SEED_CUSTOMERS.find((c) => c.id === id)!))
    expect(r('atlas')).toBe('Visited the upgrade page yesterday')
    expect(r('apex')).toBe('Renewal is due in 30 days')
    expect(r('horizon')).toBe('Asked for technical help')
    expect(r('evergreen')).toBe('No recent activity, and their maintenance has lapsed')
    for (const c of SEED_CUSTOMERS) expect(plainReason(analyzeCustomer(c))).not.toMatch(/propensity|signal type|intent score/i)
  })
})

describe("today's tasks", () => {
  it('a rep gets only their own customers, ordered by priority with deadlines first', () => {
    const r = plan('priya')
    expect(names(r)).toEqual(['apex', 'atlas']) // renewal deadline outranks the higher-scoring upgrade lead
    expect(r.tasks[0]).toMatchObject({ kind: 'deadline', reason: 'Renewal is due in 30 days', minutes: 15, priority: 'High' })
    expect(r.tasks[1]).toMatchObject({ kind: 'priority', action: 'Call Atlas Manufacturing about their V5 upgrade', reason: 'Visited the upgrade page yesterday' })
  })
  it('every task has a reason and a time estimate', () => {
    for (const t of plan('dana').tasks) {
      expect(t.reason.length).toBeGreaterThan(5)
      expect(t.minutes).toBeGreaterThan(0)
    }
  })
  it('a manager sees everyone; follow-ups and delayed accounts become tasks, low priority does not', () => {
    const r = plan('dana')
    const byId = Object.fromEntries(r.tasks.map((t) => [t.customerId, t]))
    expect(byId.horizon.kind).toBe('followup')
    expect(byId.horizon.reason).toMatch(/follow-up is due/i)
    expect(byId.evergreen.kind).toBe('delayed')
    expect(byId.evergreen.reason).toBe('The follow-up date has passed')
    expect(byId.blueridge.kind).toBe('delayed')
    expect(byId.blueridge.reason).toBe('Nobody has contacted them for over a week')
    expect(byId.summit).toBeUndefined() // Low priority, nothing due
    expect(r.customers).toBe(6)
  })
  it('is ordered by score, highest first', () => {
    const scores = plan('dana').tasks.map((t) => t.score)
    expect(scores).toEqual([...scores].sort((a, b) => b - a))
  })
  it('caps at 7 and reports how many qualified', () => {
    const lots: MentionItem[] = Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, threadId: `t${i}`, fromName: 'Marcus', text: 'ping', at: '' }))
    const r = plan('dana', { mentions: lots })
    expect(r.tasks).toHaveLength(MAX_TASKS)
    expect(r.total).toBe(16)
    expect(plan('dana', { cap: 3 }).tasks).toHaveLength(3)
  })
  it('skips customers the user already contacted today', () => {
    expect(names(generateTasks({ rows: buildRows([entry('atlas', 'priya', 'Called', 1)]), userId: 'priya', scope: 'mine', now: NOW, mentions: [], nameOf }))).toEqual(['apex'])
  })
  it('contact from yesterday does not count as done today', () => {
    expect(doneToday([entry('atlas', 'priya', 'Called', 30)], 'priya', NOW)).toEqual([])
  })
  it('does not count quote-opened or someone elses contact as done', () => {
    expect(doneToday([entry('atlas', 'priya', 'Quote opened'), entry('atlas', 'marcus', 'Called')], 'priya', NOW)).toEqual([])
    expect(doneToday([entry('atlas', 'priya', 'Called')], 'priya', NOW)).toHaveLength(1)
  })
  it('leaves out closed customers', () => {
    const rows = buildRows().map((r) => (r.analysis.customer.id === 'atlas' ? { ...r, status: 'Closed / Won' as const } : r))
    expect(names(generateTasks({ rows, userId: 'priya', scope: 'mine', now: NOW, mentions: [], nameOf }))).toEqual(['apex'])
  })
})

describe('escalations and mentions', () => {
  const rowsWith = (e: Escalation) => buildRows([], [e])
  it('puts an escalation waiting for the lead at the top', () => {
    const r = generateTasks({ rows: rowsWith(esc({ urgency: 'Urgent' })), userId: 'dana', scope: 'all', now: NOW, mentions: [], nameOf })
    expect(r.tasks[0]).toMatchObject({ kind: 'escalation', customerId: 'atlas', doneMode: 'none', escalated: true })
    expect(r.tasks[0].reason).toContain('Priya Nair asked for help: Needs pricing approval (urgent)')
  })
  it('the rep who raised it only waits, unless the lead has not answered for 2 days', () => {
    const wait = generateTasks({ rows: rowsWith(esc()), userId: 'priya', scope: 'mine', now: NOW, mentions: [], nameOf })
    expect(wait.tasks.find((t) => t.customerId === 'atlas')).toBeUndefined()
    const all = generateTasks({ rows: rowsWith(esc()), userId: 'priya', scope: 'mine', now: NOW, mentions: [], nameOf, mode: 'all' })
    expect(all.tasks.find((t) => t.customerId === 'atlas')).toMatchObject({ kind: 'waiting' })
    const late = generateTasks({ rows: rowsWith(esc({ at: new Date(NOW - 3 * DAY).toISOString() })), userId: 'priya', scope: 'mine', now: NOW, mentions: [], nameOf })
    expect(late.tasks.find((t) => t.customerId === 'atlas')).toMatchObject({ kind: 'chase', reason: 'No reply from the lead for over 2 days' })
  })
  it('a customer message that mentions you is added to that customers task', () => {
    const m: MentionItem = { id: 'm', threadId: 'atlas', fromName: 'Dana Okafor', text: 'hi', at: '' }
    const r = plan('priya', { mentions: [m] })
    expect(r.tasks).toHaveLength(2)
    expect(r.tasks.find((t) => t.customerId === 'atlas')!.reason).toContain('new message')
  })
  it('a mention in the team channel is its own reply task', () => {
    const m: MentionItem = { id: 'm', threadId: 'team', fromName: 'Marcus Webb', text: 'Can you check the Horizon notes?', at: '' }
    const t = plan('priya', { mentions: [m] }).tasks.find((x) => x.kind === 'mention')!
    expect(t).toMatchObject({ action: 'Reply to Marcus Webb in the Team channel', doneMode: 'read', priority: null, threadId: 'team' })
  })
  it('one reply task per thread', () => {
    const ms: MentionItem[] = [1, 2, 3].map((i) => ({ id: `m${i}`, threadId: 'team', fromName: 'Marcus', text: 'x', at: '' }))
    expect(plan('priya', { mentions: ms }).tasks.filter((t) => t.kind === 'mention')).toHaveLength(1)
  })
})

describe('summaries', () => {
  const all = SEED_CUSTOMERS.map((c) => analyzeCustomer(c))
  it('says what changed, in plain words', () => {
    expect(headline(all[0])).toBe('Atlas visited the TOP Server upgrade page yesterday')
    expect(headline(all.find((a) => a.customer.id === 'apex')!)).toBe('Apex renews in 30 days')
    expect(headline(all.find((a) => a.customer.id === 'summit')!)).toBeNull()
  })
  it('summarises the top customers', () => {
    expect(changeSummary(all)).toBe('Atlas visited the TOP Server upgrade page yesterday. Apex renews in 30 days.')
    expect(changeSummary([])).toBe('Nothing new has come in from customers.')
  })
  it('greets by time of day and counts customers', () => {
    expect(greeting(new Date(2026, 0, 1, 8).getTime())).toBe('Good morning')
    expect(greeting(new Date(2026, 0, 1, 14).getTime())).toBe('Good afternoon')
    expect(greeting(new Date(2026, 0, 1, 20).getTime())).toBe('Good evening')
    expect(needLine('Priya', 4, new Date(2026, 0, 1, 8).getTime())).toBe('Good morning, Priya. 4 customers need you today.')
    expect(needLine('Priya', 1, NOW)).toContain('1 customer needs you today.')
    expect(needLine('Priya', 0, NOW)).toContain('all caught up')
  })
})

describe('routes', () => {
  it('maps the new sections and keeps old links working', () => {
    expect(parseRoute('')).toEqual({ section: 'today' })
    expect(parseRoute('#/')).toEqual({ section: 'today' })
    expect(parseRoute('#/customers?status=Delayed')).toEqual({ section: 'customers', status: 'Delayed' })
    expect(parseRoute('#/customers?status=Nope')).toEqual({ section: 'customers', status: undefined })
    expect(parseRoute('#/analytics')).toEqual({ section: 'insights' })
    expect(parseRoute('#/ideas')).toEqual({ section: 'team', tab: 'ideas' })
    expect(parseRoute('#/escalations')).toEqual({ section: 'team', tab: 'escalations' })
    expect(parseRoute('#/team')).toEqual({ section: 'team', tab: 'chat' })
    expect(parseRoute('#/team/performance')).toEqual({ section: 'team', tab: 'performance' })
    expect(parseRoute('#/staff/priya')).toEqual({ section: 'activity', staffId: 'priya' })
    expect(parseRoute('#/whatever')).toEqual({ section: 'today' })
  })
})

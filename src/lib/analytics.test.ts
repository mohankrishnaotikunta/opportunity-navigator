import { describe, expect, it } from 'vitest'
import { avgDaysToFirstTouch, breakdown, funnel, generateInsights, maintenanceCoverage, portfolioAverages, quadrantOf, signalMix, stakeByType, teamPerformance, versionHealth, type AnalyticsRow } from './analytics'
import { createSeedState, SEED_CUSTOMERS, STAFF } from './seed'
import { analyzeCustomer } from './scoring'
import type { EngagementStatus, HistoryEntry } from './types'

const NOW = new Date(2026, 5, 15, 12).getTime()
const seed = createSeedState(NOW)
const analyses = SEED_CUSTOMERS.map((c) => analyzeCustomer(c))
const rows = (status: EngagementStatus = 'To approach', history: HistoryEntry[] = []): AnalyticsRow[] =>
  analyses.map((analysis) => ({ analysis, status, history: history.filter((h) => h.customerId === analysis.customer.id) }))

describe('coverage and version health', () => {
  it('25 of 103 licenses are covered, 78 are not', () => {
    const c = maintenanceCoverage(analyses)
    expect([c.covered, c.uncovered, c.total]).toEqual([25, 78, 103])
    expect(c.byProduct.find((p) => p.product === 'TOP Server')).toMatchObject({ covered: 15, uncovered: 70 })
    expect(c.byProduct.find((p) => p.product === 'OPC Router')).toMatchObject({ covered: 10, uncovered: 0 })
  })
  it('groups licenses by version status', () => {
    const v = versionHealth(analyses)
    expect(v.totals).toEqual({ Current: 19, Behind: 29, 'Major-behind': 47, 'End-of-life': 8 })
  })
})

describe('stake, signals, quadrants', () => {
  it('sorts licenses at stake descending and ignores closed customers', () => {
    const s = stakeByType(rows())
    expect(s[0]).toMatchObject({ type: 'Win-back', licenses: 35 })
    expect(s.map((x) => x.licenses)).toEqual([...s.map((x) => x.licenses)].sort((a, b) => b - a))
    const closed = rows('Closed / Won')
    expect(stakeByType(closed)).toEqual([])
  })
  it('counts every signal type, including zeros', () => {
    const m = Object.fromEntries(signalMix(analyses).map((x) => [x.signal, x.count]))
    expect(m).toEqual({ Intent: 2, 'Support need': 1, Deadline: 1, Engagement: 1, Silent: 2 })
  })
  it('assigns quadrants', () => {
    expect(quadrantOf(95, 66)).toBe('Act now')
    expect(quadrantOf(0, 100)).toBe('Protect')
    expect(quadrantOf(70, 25)).toBe('Nurture')
    expect(quadrantOf(30, 5)).toBe('Monitor')
    expect(quadrantOf(50, 50)).toBe('Act now')
  })
})

describe('funnel', () => {
  it('counts stages from logged actions', () => {
    const h = (customerId: string, type: HistoryEntry['type']): HistoryEntry => ({ id: customerId + type, customerId, staffId: 'priya', type, note: '', at: new Date(NOW).toISOString() })
    const f = funnel(rows('Approached', [h('atlas', 'Called'), h('atlas', 'Quote opened'), h('horizon', 'Emailed'), h('apex', 'Won')]))
    expect(f.stages.map((s) => s.count)).toEqual([7, 3, 1, 1])
  })
  it('does not count escalation entries or quote opens as outreach', () => {
    const e: HistoryEntry = { id: 'e', customerId: 'atlas', staffId: 'priya', type: 'Escalated', note: '', at: new Date(NOW).toISOString(), escalationId: 'x' }
    expect(funnel(rows('To approach', [e])).stages[1].count).toBe(0)
  })
  it('reports delayed and escalated customers', () => {
    const r = rows()
    r[0].status = 'Delayed'
    r[1].status = 'Escalated'
    r[2].status = 'Escalated'
    expect(funnel(r)).toMatchObject({ delayed: 1, escalated: 2 })
  })
})

describe('team performance', () => {
  it('averages days from assignment to first touch', () => {
    expect(avgDaysToFirstTouch('marcus', seed.assignments, seed.history)).toBeCloseTo(2.5, 1)
    expect(avgDaysToFirstTouch('jordan', seed.assignments, seed.history)).toBeCloseTo(2, 1)
    expect(avgDaysToFirstTouch('priya', seed.assignments, seed.history)).toBeNull()
  })
  it('summarises actions, delays and escalations per rep', () => {
    const statuses = { blueridge: 'Delayed', evergreen: 'Delayed' } as Record<string, EngagementStatus>
    const t = teamPerformance({ staff: STAFF, history: seed.history, assignments: seed.assignments, escalations: [], statuses })
    expect(t.find((x) => x.staff.id === 'marcus')).toMatchObject({ actions: 2, delayed: 0, escalationsRaised: 0 })
    expect(t.find((x) => x.staff.id === 'elena')).toMatchObject({ delayed: 1 })
    expect(t.find((x) => x.staff.id === 'sam')).toBeUndefined()
  })
})

describe('score breakdown', () => {
  it('segments add up to the score when not capped', () => {
    const b = breakdown(analyses[0])
    for (const d of b) expect(Math.round(d.segments.reduce((s, x) => s + x.widthPct, 0))).toBe(d.score)
  })
  it('scales segments down when the raw total passes 100', () => {
    const evergreen = analyses.find((a) => a.customer.id === 'evergreen')!
    const extra = { id: 'x', dimension: 'impact' as const, points: 20, label: 'extra', detail: '' }
    const impact = breakdown({ ...evergreen, hits: [...evergreen.hits, extra] }).find((d) => d.dimension === 'impact')!
    expect(impact.total).toBeGreaterThan(100)
    expect(impact.segments.reduce((s, x) => s + x.widthPct, 0)).toBeCloseTo(100)
  })
  it('computes portfolio averages', () => {
    const avg = portfolioAverages(analyses)
    expect(avg.urgency).toBe(Math.round(analyses.reduce((s, a) => s + a.scores.urgency, 0) / 7))
  })
})

describe('insights', () => {
  it('are generated from the numbers', () => {
    const text = generateInsights(rows()).join('\n')
    expect(text).toContain('76% of licenses (78 of 103)')
    expect(text).toContain('Evergreen Utilities is the largest silent account: 35 licenses, 34% of all licenses')
  })
  it('change when the data changes', () => {
    const changed = rows().map((r) => ({ ...r, analysis: { ...r.analysis, maintenanceGap: false } }))
    expect(generateInsights(changed)[0]).toContain('0% of licenses (0 of 103)')
  })
  it('returns nothing for an empty portfolio', () => {
    expect(generateInsights([])).toEqual([])
  })
})

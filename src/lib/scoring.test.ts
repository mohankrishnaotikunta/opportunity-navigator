import { describe, expect, it } from 'vitest'
import { parseActivity, parseVersion } from './parse'
import { SEED_CUSTOMERS } from './seed'
import {
  analyzeCustomer,
  blend,
  getAccountSize,
  getVersionStatus,
  priorityFromScore,
  rankCustomers,
} from './scoring'

const byName = (n: string) => analyzeCustomer(SEED_CUSTOMERS.find((c) => c.name.startsWith(n))!)

describe('parsing', () => {
  it('parses renewal window', () => {
    expect(parseActivity('Renewal due in 30 days').daysUntilRenewal).toBe(30)
  })
  it('parses "yesterday" as 1 day', () => {
    expect(parseActivity('Visited upgrade page yesterday')).toMatchObject({ kind: 'upgrade-page', ageDays: 1 })
  })
  it('handles no activity and no renewal date', () => {
    expect(parseActivity('No recent activity')).toEqual({ kind: 'none', ageDays: null, daysUntilRenewal: null })
  })
  it('parses versions', () => {
    expect(parseVersion('V5.7')).toEqual({ major: 5, minor: 7 })
    expect(parseVersion('V5')).toEqual({ major: 5, minor: 0 })
    expect(parseVersion('garbage')).toBeNull()
  })
})

describe('derived fields', () => {
  it('derives version status', () => {
    expect(byName('Atlas').versionStatus).toBe('Major-behind')
    expect(byName('Horizon').versionStatus).toBe('Behind')
    expect(byName('Meridian').versionStatus).toBe('Current')
    expect(byName('Summit').versionStatus).toBe('Current')
    expect(byName('Apex').versionStatus).toBe('Behind')
    expect(byName('Blue Ridge').versionStatus).toBe('End-of-life')
    expect(getVersionStatus({ ...SEED_CUSTOMERS[0], version: 'V9' }).status).toBe('Current')
  })
  it('derives signal types', () => {
    expect(byName('Atlas').signalType).toBe('Intent')
    expect(byName('Meridian').signalType).toBe('Intent')
    expect(byName('Horizon').signalType).toBe('Support need')
    expect(byName('Apex').signalType).toBe('Deadline')
    expect(byName('Summit').signalType).toBe('Engagement')
    expect(byName('Evergreen').signalType).toBe('Silent')
  })
  it('derives maintenance gap and size', () => {
    expect(byName('Atlas').maintenanceGap).toBe(true)
    expect(byName('Summit').maintenanceGap).toBe(false)
    expect(getAccountSize(4)).toBe('Small')
    expect(getAccountSize(15)).toBe('Medium')
    expect(getAccountSize(35)).toBe('Large')
  })
})

describe('opportunity types and priorities (sanity check from the brief)', () => {
  const expected: [string, string, string[]][] = [
    ['Atlas', 'Upgrade Lead', ['High']],
    ['Apex', 'Renewal', ['High']],
    ['Horizon', 'Support-to-Sale', ['High']],
    ['Evergreen', 'Win-back', ['High', 'Medium']],
    ['Meridian', 'Cross-sell', ['Medium']],
    ['Blue Ridge', 'Migrate off EOL', ['Medium']],
    ['Summit', 'Nurture', ['Low']],
  ]
  it.each(expected)('%s', (name, type, priorities) => {
    const a = byName(name)
    expect(a.opportunityType).toBe(type)
    expect(priorities).toContain(a.priority)
  })

  it('ranks the top group first and Summit last', () => {
    const ranked = rankCustomers(SEED_CUSTOMERS).map((a) => a.customer.name.split(' ')[0])
    expect(new Set(ranked.slice(0, 3))).toEqual(new Set(['Atlas', 'Apex', 'Horizon']))
    expect(new Set(ranked.slice(3, 6))).toEqual(new Set(['Evergreen', 'Meridian', 'Blue']))
    expect(ranked[6]).toBe('Summit')
  })
})

describe('score model', () => {
  it('keeps every score in 0..100', () => {
    for (const a of rankCustomers(SEED_CUSTOMERS)) {
      for (const v of Object.values(a.scores)) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(100)
      }
    }
  })
  it('rule points per dimension add up to the score (before the cap)', () => {
    const a = byName('Atlas')
    const sum = (d: string) => a.hits.filter((h) => h.dimension === d).reduce((s, h) => s + h.points, 0)
    expect(Math.min(100, sum('urgency'))).toBe(a.scores.urgency)
    expect(Math.min(100, sum('intent'))).toBe(a.scores.intent)
    expect(Math.min(100, sum('impact'))).toBe(a.scores.impact)
  })
  it('explains Atlas with the rules from the brief', () => {
    const ids = byName('Atlas').hits.map((h) => h.id)
    expect(ids).toEqual(expect.arrayContaining(['fresh-intent', 'major-behind', 'maintenance-gap']))
  })
  it('blends with default 40/30/30 weights', () => {
    expect(blend({ urgency: 100, intent: 0, impact: 0 }, { urgency: 40, intent: 30, impact: 30 })).toBe(40)
  })
  it('normalises weights that do not sum to 100', () => {
    expect(blend({ urgency: 80, intent: 40, impact: 0 }, { urgency: 1, intent: 1, impact: 0 })).toBe(60)
  })
  it('returns 0 when all weights are zero', () => {
    expect(blend({ urgency: 80, intent: 40, impact: 20 }, { urgency: 0, intent: 0, impact: 0 })).toBe(0)
  })
  it('maps priority thresholds', () => {
    expect(priorityFromScore(55)).toBe('High')
    expect(priorityFromScore(54)).toBe('Medium')
    expect(priorityFromScore(35)).toBe('Medium')
    expect(priorityFromScore(34)).toBe('Low')
  })
  it('weights change the ranking', () => {
    const intentOnly = rankCustomers(SEED_CUSTOMERS, { urgency: 0, intent: 100, impact: 0 })
    expect(intentOnly[0].customer.name).toBe('Atlas Manufacturing')
    const impactOnly = rankCustomers(SEED_CUSTOMERS, { urgency: 0, intent: 0, impact: 100 })
    expect(impactOnly[0].customer.name).toBe('Evergreen Utilities')
  })
  it('flags time-sensitive triggers', () => {
    const names = rankCustomers(SEED_CUSTOMERS).filter((a) => a.timeSensitive).map((a) => a.customer.name.split(' ')[0])
    expect(new Set(names)).toEqual(new Set(['Atlas', 'Apex', 'Horizon']))
  })
})

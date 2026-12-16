import { describe, expect, it } from 'vitest'
import { briefFor, bulletWords, MAX_WORDS } from './brief'
import { assessDrift, driftCounts, projectedNext, versionPosition } from './drift'
import { analyzeCustomer } from './scoring'
import { SEED_CUSTOMERS } from './seed'
import type { Customer } from './types'

const byId = Object.fromEntries(SEED_CUSTOMERS.map((c) => [c.id, analyzeCustomer(c)]))
const state = (id: string) => assessDrift(byId[id]).state
const custom = (o: Partial<Customer>) => analyzeCustomer({ ...SEED_CUSTOMERS[1], ...o })

describe('drift across the seed customers', () => {
  it('Evergreen and Blue Ridge are Drifting, Summit is Healthy', () => {
    expect(state('evergreen')).toBe('Drifting')
    expect(state('blueridge')).toBe('Drifting')
    expect(state('summit')).toBe('Healthy')
  })
  it('the rest', () => {
    expect(state('atlas')).toBe('Cooling') // lapsed and two majors behind, but showing buying interest
    expect(state('horizon')).toBe('Cooling')
    expect(state('apex')).toBe('Healthy') // active, renewal coming, one minor behind
    expect(state('meridian')).toBe('Healthy')
  })
  it('counts them', () => {
    expect(driftCounts(Object.values(byId))).toEqual({ Healthy: 3, Cooling: 2, Drifting: 2 })
  })
  it('explains in one line', () => {
    expect(assessDrift(byId.evergreen).reason).toBe('Drifting: no activity, no maintenance, 2 major versions behind')
    expect(assessDrift(byId.blueridge).reason).toBe('Drifting: no activity, no maintenance, end-of-life product')
    expect(assessDrift(byId.summit).reason).toBe('Healthy: recent engagement, maintenance active, current version')
    expect(assessDrift(byId.atlas).reason).toBe('Cooling: no maintenance, 2 major versions behind')
  })
})

describe('drift rules', () => {
  it('active maintenance, current version and engagement is Healthy', () => {
    expect(assessDrift(custom({ version: 'V5.7', maintenance: 'Active', recentActivity: 'Downloaded documentation' })).state).toBe('Healthy')
  })
  it('silence alone is Cooling, and being a little behind as well tips it to Drifting', () => {
    expect(assessDrift(custom({ version: 'V5.7', maintenance: 'Active', recentActivity: 'No recent activity' })).state).toBe('Cooling')
    expect(assessDrift(custom({ version: 'V5.7', maintenance: 'Inactive', recentActivity: 'No recent activity' })).state).toBe('Cooling')
    expect(assessDrift(custom({ version: 'V5.6', maintenance: 'Inactive', recentActivity: 'No recent activity' })).state).toBe('Drifting')
  })
  it('more risk never gives a better state', () => {
    const order = ['Healthy', 'Cooling', 'Drifting']
    for (const a of Object.values(byId)) expect(order).toContain(assessDrift(a).state)
    const sorted = Object.values(byId).map(assessDrift).sort((x, y) => x.risk - y.risk)
    const idx = sorted.map((d) => order.indexOf(d.state))
    expect(idx).toEqual([...idx].sort())
  })
})

describe('timeline text', () => {
  it('version position in words', () => {
    expect(versionPosition(byId.evergreen)).toBe('2 major versions behind')
    expect(versionPosition(byId.horizon)).toBe('1 major version behind')
    expect(versionPosition(byId.apex)).toBe('1 minor version behind')
    expect(versionPosition(byId.summit)).toBe('Current')
    expect(versionPosition(byId.blueridge)).toBe('End-of-life')
  })
  it('projected next step comes from the opportunity type', () => {
    expect(projectedNext(byId.atlas)).toBe('Likely to upgrade')
    expect(projectedNext(byId.apex)).toBe('Renewal decision in 30 days')
    expect(projectedNext(byId.evergreen)).toBe('Risk of churn if no contact')
    expect(projectedNext(byId.blueridge)).toBe('Migration needed (end-of-life)')
    expect(projectedNext(byId.meridian)).toBe('Cross-sell opportunity')
  })
})

describe('short bullets', () => {
  it('give each group 1 to 2 bullets of 12 words or fewer, for every customer', () => {
    for (const a of Object.values(byId)) {
      const b = briefFor(a)
      for (const group of [b.happened, b.matters, b.whyNow]) {
        expect(group.length).toBeGreaterThanOrEqual(1)
        expect(group.length).toBeLessThanOrEqual(2)
        for (const bullet of group) expect(bulletWords(bullet), `${a.customer.name}: ${bullet.lead} ${bullet.text}`).toBeLessThanOrEqual(MAX_WORDS)
      }
    }
  })
  it('leads with a keyword', () => {
    expect(briefFor(byId.atlas).happened[0]).toEqual({ lead: 'Upgrade intent', text: 'visited the upgrade page yesterday' })
  })
})

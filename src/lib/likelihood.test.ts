import { describe, expect, it } from 'vitest'
import { SEED_CUSTOMERS } from './seed'
import { analyzeCustomer, assessLikelihood, bandFromScore } from './scoring'
import { highValueLowLikelihood, likelihoodBands, type LikelihoodRow } from './analytics'
import type { HistoryEntry } from './types'

const NOW = Date.UTC(2026, 5, 15, 12)
let n = 0
const entry = (customerId: string, type: HistoryEntry['type'], minutesAfter = 0): HistoryEntry => ({
  id: `h${n++}`, customerId, staffId: 'priya', type, note: '', at: new Date(NOW + minutesAfter * 60_000).toISOString(),
})
const find = (name: string) => SEED_CUSTOMERS.find((c) => c.name.startsWith(name))!
const analysis = (name: string) => analyzeCustomer(find(name))
const lk = (name: string, types: HistoryEntry['type'][] = []) =>
  assessLikelihood(analysis(name), types.map((t, i) => entry(find(name).id, t, i)))

describe('likelihood from the seed data', () => {
  const all = SEED_CUSTOMERS.map((c) => ({ name: c.name.split(' ')[0], l: assessLikelihood(analyzeCustomer(c)) }))

  it('Atlas has the highest likelihood to upgrade', () => {
    const top = [...all].filter((x) => x.l.upgrade.kind === 'upgrade' && x.l.upgrade.applicable).sort((a, b) => b.l.upgrade.score - a.l.upgrade.score)[0]
    expect(top.name).toBe('Atlas')
    expect(top.l.upgrade.band).toBe('High')
  })
  it('Apex has the highest likelihood to renew', () => {
    const top = [...all].sort((a, b) => b.l.renew.score - a.l.renew.score)[0]
    expect(top.name).toBe('Apex')
    expect(top.l.renew.band).toBe('High')
  })
  it('Blue Ridge is routed to migration, not upgrade', () => {
    const l = lk('Blue Ridge')
    expect(l.upgrade.kind).toBe('migrate')
    expect(l.upgrade.drivers.some((d) => d.label.includes('route to migration'))).toBe(true)
    expect(l.upgrade.drivers.some((d) => d.id === 'major-behind' || d.id === 'behind')).toBe(false)
  })
  it('Evergreen has low confidence and low likelihood', () => {
    const l = lk('Evergreen')
    expect(l.confidence.level).toBe('Low')
    expect(l.best.band).toBe('Low')
  })
  it('confidence: several agreeing signals is High, one weak signal is Low', () => {
    expect(lk('Atlas').confidence.level).toBe('High')
    expect(lk('Apex').confidence.level).toBe('High')
    expect(lk('Meridian').confidence.level).toBe('Medium')
    expect(lk('Summit').confidence.level).toBe('Low')
  })
  it('upgrade does not apply to a customer already on the latest version', () => {
    expect(lk('Summit').upgrade).toMatchObject({ applicable: false, band: 'N/A' })
    expect(lk('Meridian').upgrade.applicable).toBe(false)
  })
  it('every score is within 0 to 100 and drivers add up to it', () => {
    for (const { l } of all) {
      for (const line of [l.upgrade, l.renew]) {
        if (!line.applicable) continue
        const sum = line.drivers.reduce((s, d) => s + d.points, 0)
        expect(line.score).toBe(Math.max(0, Math.min(100, Math.round(sum))))
        expect(line.band).toBe(bandFromScore(line.score))
      }
    }
  })
  it('lists signed drivers, e.g. a fresh upgrade-page visit', () => {
    const d = lk('Atlas').upgrade.drivers
    expect(d.find((x) => x.id === 'upgrade-page')).toMatchObject({ label: 'Fresh upgrade-page visit', points: 30 })
    expect(lk('Evergreen').upgrade.drivers.find((x) => x.id === 'no-activity')?.points).toBe(-25)
  })
  it('does not change the existing priority scores', () => {
    const a = analysis('Atlas')
    const before = JSON.stringify(a)
    assessLikelihood(a, [entry('atlas', 'Won')])
    expect(JSON.stringify(a)).toBe(before)
    expect(a.scores).toMatchObject({ urgency: 55, intent: 95, impact: 66, overall: 70 })
  })
})

describe('staff actions move the likelihood', () => {
  const base = lk('Horizon').upgrade.score
  it('Demo booked raises it and shows as a feedback driver', () => {
    const l = lk('Horizon', ['Demo booked'])
    expect(l.upgrade.score).toBe(base + 20)
    expect(l.upgrade.drivers.find((d) => d.kind === 'feedback')).toMatchObject({ label: 'Staff logged: Demo booked', points: 20 })
  })
  it('Quote opened and Quote sent raise it', () => {
    expect(lk('Horizon', ['Quote opened']).upgrade.score).toBe(base + 10)
    expect(lk('Horizon', ['Quote sent']).upgrade.score).toBeGreaterThan(base + 10)
    expect(lk('Horizon', ['Quote opened']).renew.score).toBeGreaterThan(lk('Horizon').renew.score)
  })
  it('the same action type counts once', () => {
    expect(lk('Horizon', ['Demo booked', 'Demo booked']).upgrade.score).toBe(base + 20)
  })
  it('one No answer does not lower it, repeated tries do, down to a cap', () => {
    expect(lk('Horizon', ['No answer']).upgrade.score).toBe(base)
    expect(lk('Horizon', ['No answer', 'No answer']).upgrade.score).toBe(base - 10)
    expect(lk('Horizon', ['No answer', 'Left voicemail', 'No answer']).upgrade.score).toBe(base - 20)
    expect(lk('Horizon', Array(10).fill('No answer')).upgrade.score).toBe(base - 30)
  })
  it('Won sets it to Won, Not interested sets it to Lost', () => {
    const won = lk('Horizon', ['Won'])
    expect(won.outcome).toBe('Won')
    expect([won.upgrade.band, won.renew.band, won.best.band]).toEqual(['Won', 'Won', 'Won'])
    expect(won.upgrade.score).toBe(100)
    const lost = lk('Horizon', ['Not interested'])
    expect(lost.outcome).toBe('Lost')
    expect([lost.upgrade.band, lost.renew.band]).toEqual(['Lost', 'Lost'])
    expect(lost.upgrade.score).toBe(0)
    expect(won.upgrade.drivers[0].label).toContain('Won')
  })
  it('the latest decisive outcome wins', () => {
    const l = assessLikelihood(analysis('Horizon'), [entry('horizon', 'Not interested', 0), entry('horizon', 'Won', 5)])
    expect(l.outcome).toBe('Won')
  })
  it('feedback raises confidence', () => {
    expect(lk('Evergreen').confidence.level).toBe('Low')
    expect(lk('Evergreen', ['Demo booked', 'Quote opened']).confidence.level).toBe('Medium')
  })
  it('moves a Low account up a band', () => {
    expect(lk('Evergreen').upgrade.band).toBe('Low')
    expect(lk('Evergreen', ['Quote opened']).upgrade.band).toBe('Medium')
    expect(lk('Evergreen', ['Demo booked', 'Quote sent']).upgrade.band).toBe('High')
  })
})

describe('likelihood analytics', () => {
  const rows = (): LikelihoodRow[] =>
    SEED_CUSTOMERS.map((c) => {
      const a = analyzeCustomer(c)
      return { analysis: a, status: 'To approach' as const, history: [], likelihood: assessLikelihood(a, []) }
    })
  it('counts customers per band for each likelihood', () => {
    const b = Object.fromEntries(likelihoodBands(rows()).map((x) => [x.band, x]))
    expect(b.High.upgrade).toBe(1)
    expect(b.High.renew).toBe(1)
    expect(b['N/A'].upgrade).toBe(2)
    const total = (k: 'upgrade' | 'renew') => likelihoodBands(rows()).reduce((s, x) => s + x[k], 0)
    expect(total('upgrade')).toBe(7)
    expect(total('renew')).toBe(7)
  })
  it('lists valuable accounts with low likelihood, such as Evergreen, with a different approach', () => {
    const list = highValueLowLikelihood(rows())
    expect(list[0].row.analysis.customer.name).toBe('Evergreen Utilities')
    expect(list[0].approach).toMatch(/signal|silent|re-engagement/i)
    expect(list.map((x) => x.row.analysis.customer.name)).not.toContain('Atlas Manufacturing')
  })
})

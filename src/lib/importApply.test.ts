import { describe, expect, it } from 'vitest'
import { applyImport, latestImport, revertImport } from './importApply'
import type { Draft } from './importMap'
import { planImport } from './importMap'
import { createSeedState, SEED_CUSTOMERS } from './seed'
import { analyzeCustomer } from './scoring'
import type { ImportRecord } from './types'

const NOW = new Date(2026, 5, 15).getTime()
const d = (o: Partial<Draft>): Draft => ({ customer: 'Newco', product: 'TOP Server', version: 'V5', maintenance: 'Inactive', activity: 'Visited upgrade page yesterday', licenses: '10', ...o })

const record = (id: string, plan: ReturnType<typeof planImport>): ImportRecord => ({ id, staffId: 'dana', fileName: 'f.xlsx', at: new Date(NOW).toISOString(), added: plan.add.map((c) => c.id), updated: plan.update.map((u) => u.before), skipped: plan.skipped, invalid: plan.invalid })

describe('applying and undoing an import', () => {
  const base = createSeedState(NOW)
  const plan = planImport({ drafts: [d({}), d({ customer: 'Atlas Manufacturing', licenses: '99' })], resolutions: ['new', 'update'], existing: base.customers })
  const after = applyImport(base, plan, record('i1', plan), 'dana')

  it('adds, updates, assigns and records', () => {
    expect(after.customers).toHaveLength(8)
    expect(after.customers.find((c) => c.id === 'atlas')!.licenses).toBe(99)
    expect(after.assignments.newco.repId).toBe('dana')
    expect(after.imports).toHaveLength(1)
  })
  it('scores new customers with the existing scoring', () => {
    const c = after.customers.find((x) => x.id === 'newco')!
    expect(analyzeCustomer(c).priority).toBe('High') // inactive maintenance plus upgrade page visit, as for Atlas
  })
  it('undo removes what was added, including its history, and restores updates', () => {
    const logged = { ...after, history: [...after.history, { id: 'h', customerId: 'newco', staffId: 'dana', type: 'Called' as const, note: '', at: '' }] }
    const undone = revertImport(logged, 'i1', 'now')
    expect(undone.customers).toEqual(SEED_CUSTOMERS)
    expect(undone.assignments.newco).toBeUndefined()
    expect(undone.history.some((h) => h.customerId === 'newco')).toBe(false)
    expect(undone.imports[0].undoneAt).toBe('now')
    expect(latestImport(undone.imports)).toBeUndefined()
  })
  it('only the latest import can be undone, and only once', () => {
    const p2 = planImport({ drafts: [d({ customer: 'Second' })], resolutions: [], existing: after.customers })
    const two = applyImport(after, p2, record('i2', p2), 'dana')
    expect(revertImport(two, 'i1', 'x')).toBe(two)
    const once = revertImport(two, 'i2', 'x')
    expect(once.customers).toHaveLength(8)
    expect(revertImport(once, 'i2', 'y')).toBe(once)
    expect(latestImport(once.imports)?.id).toBe('i1')
  })
})

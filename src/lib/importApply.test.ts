import { describe, expect, it } from 'vitest'
import { applyImport } from './importApply'
import type { Draft } from './importMap'
import { planImport } from './importMap'
import { createSeedState } from './seed'
import { analyzeCustomer } from './scoring'
import type { ImportRecord } from './types'

const NOW = new Date(2026, 5, 15).getTime()
const d = (o: Partial<Draft>): Draft => ({ customer: 'Newco', product: 'TOP Server', version: 'V5', maintenance: 'Inactive', activity: 'Visited upgrade page yesterday', licenses: '10', ...o })

describe('applying an upload', () => {
  const base = createSeedState(NOW)
  // Duplicates are updated, which is what the Upload customers button does
  const plan = planImport({ drafts: [d({}), d({ customer: 'Atlas Manufacturing', licenses: '99' }), d({ customer: 'Bad', licenses: 'x' })], resolutions: ['new', 'update', 'update'], existing: base.customers })
  const record: ImportRecord = { id: 'i1', staffId: 'dana', fileName: 'f.xlsx', at: new Date(NOW).toISOString(), loaded: plan.loaded.length, added: plan.add.length, updated: plan.update.length, skipped: plan.skipped + plan.invalid }
  const after = applyImport(base, plan, record, 'dana')

  it('adds, updates, assigns and records', () => {
    expect(after.customers).toHaveLength(8)
    expect(after.customers.find((c) => c.id === 'atlas')!.licenses).toBe(99)
    expect(after.assignments.newco.repId).toBe('dana')
    expect(after.imports).toEqual([record])
    expect(record).toMatchObject({ loaded: 2, added: 1, updated: 1, skipped: 1 })
  })
  it('scores new customers with the existing scoring', () => {
    expect(analyzeCustomer(after.customers.find((x) => x.id === 'newco')!).priority).toBe('High')
  })
  it('lists every loaded customer, including ones that did not change', () => {
    const same = d({ customer: 'Atlas Manufacturing', version: 'V5', licenses: '12' })
    const p = planImport({ drafts: [same], resolutions: ['update'], existing: base.customers })
    expect(p.unchanged).toBe(1)
    expect(p.loaded.map((c) => c.id)).toEqual(['atlas'])
  })
})

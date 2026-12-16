import type { ImportPlan } from './importMap'
import type { PersistedState } from './seed'
import type { ImportRecord } from './types'

/** Adds the planned customers (assigned to `assigneeId`), applies the updates and records the upload. Pure. */
export function applyImport(state: PersistedState, plan: ImportPlan, record: ImportRecord, assigneeId: string): PersistedState {
  const updates = new Map(plan.update.map((u) => [u.before.id, u.after]))
  const assignments = { ...state.assignments }
  for (const c of plan.add) assignments[c.id] = { repId: assigneeId, assignedAt: record.at }
  return {
    ...state,
    customers: [...state.customers.map((c) => updates.get(c.id) ?? c), ...plan.add],
    assignments,
    imports: [...state.imports, record],
  }
}

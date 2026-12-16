import type { ImportPlan } from './importMap'
import type { PersistedState } from './seed'
import type { ImportRecord } from './types'

/** Adds the planned customers (assigned to `assigneeId`) and applies the updates. Pure. */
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

/** The latest import that has not been undone. Only this one can be undone. */
export const latestImport = (imports: ImportRecord[]) => [...imports].reverse().find((i) => !i.undoneAt)

/** Removes what the import added (with anything logged on those customers) and restores what it changed. Pure. */
export function revertImport(state: PersistedState, importId: string, at: string): PersistedState {
  const rec = state.imports.find((i) => i.id === importId)
  if (!rec || rec.undoneAt || latestImport(state.imports)?.id !== importId) return state
  const gone = new Set(rec.added)
  const before = new Map(rec.updated.map((c) => [c.id, c]))
  const assignments = { ...state.assignments }
  for (const id of gone) delete assignments[id]
  return {
    ...state,
    customers: state.customers.filter((c) => !gone.has(c.id)).map((c) => before.get(c.id) ?? c),
    assignments,
    history: state.history.filter((h) => !gone.has(h.customerId)),
    messages: state.messages.filter((m) => !gone.has(m.threadId)),
    escalations: state.escalations.filter((e) => !gone.has(e.customerId)),
    imports: state.imports.map((i) => (i.id === importId ? { ...i, undoneAt: at } : i)),
  }
}

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react'
import { PERMISSIONS, type Permissions } from './permissions'
import { createSeedState, SEED_CUSTOMERS, STAFF, type PersistedState } from './seed'
import { analyzeCustomer } from './scoring'
import { deriveStatus, lastTouch } from './status'
import type { Analysis, Assignment, EngagementStatus, HistoryEntry, HistoryType, Staff, Weights } from './types'

const STORAGE_KEY = 'opportunity-navigator:v1'

type Action =
  | { type: 'log'; entry: HistoryEntry }
  | { type: 'reassign'; customerId: string; toRepId: string; entry: HistoryEntry; assignedAt: string }
  | { type: 'setUser'; userId: string }
  | { type: 'setWeights'; weights: Weights }
  | { type: 'replace'; state: PersistedState }

function reducer(state: PersistedState, a: Action): PersistedState {
  switch (a.type) {
    case 'log':
      return { ...state, history: [...state.history, a.entry] } // append-only
    case 'reassign':
      return {
        ...state,
        history: [...state.history, a.entry],
        assignments: { ...state.assignments, [a.customerId]: { repId: a.toRepId, assignedAt: a.assignedAt } },
      }
    case 'setUser':
      return { ...state, currentUserId: a.userId }
    case 'setWeights':
      return { ...state, weights: a.weights }
    case 'replace':
      return a.state
  }
}

function load(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState
      if (parsed.version === 1 && Array.isArray(parsed.history) && parsed.assignments && parsed.weights) return parsed
    }
  } catch {
    /* fall through to seed */
  }
  return createSeedState()
}

export interface Row {
  analysis: Analysis
  assignment: Assignment
  rep: Staff
  status: EngagementStatus
  history: HistoryEntry[] // newest first
  lastTouch?: HistoryEntry
}

interface Store {
  now: number
  user: Staff
  can: Permissions
  staff: Staff[]
  weights: Weights
  rows: Row[]
  history: HistoryEntry[] // newest first, all customers
  getStaff: (id: string) => Staff
  logAction: (customerId: string, type: HistoryType, note: string, followUpDate?: string) => boolean
  reassign: (customerId: string, toRepId: string) => boolean
  setUser: (id: string) => void
  setWeights: (w: Weights) => void
  resetDemo: () => void
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load)
  const [now, setNow] = useState(() => Date.now())

  // Persist, and keep the clock moving so statuses ("delayed after 7 days") stay correct.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* storage full or blocked: the demo still works in memory */
    }
  }, [state])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])
  // Live updates across tabs.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return
      try {
        dispatch({ type: 'replace', state: JSON.parse(e.newValue) })
        setNow(Date.now())
      } catch {
        /* ignore */
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const getStaff = useCallback((id: string) => STAFF.find((s) => s.id === id) ?? STAFF[0], [])
  const user = getStaff(state.currentUserId)
  const can = PERMISSIONS[user.role]

  const history = useMemo(() => [...state.history].sort((a, b) => b.at.localeCompare(a.at)), [state.history])

  const rows = useMemo<Row[]>(() => {
    return SEED_CUSTOMERS.map((c) => {
      const analysis = analyzeCustomer(c, state.weights)
      const assignment = state.assignments[c.id]
      const h = history.filter((e) => e.customerId === c.id)
      return {
        analysis,
        assignment,
        rep: getStaff(assignment.repId),
        status: deriveStatus(h, assignment.assignedAt, now),
        history: h,
        lastTouch: lastTouch(h),
      }
    }).sort((a, b) => b.analysis.scores.overall - a.analysis.scores.overall)
  }, [state.weights, state.assignments, history, now, getStaff])

  const logAction: Store['logAction'] = useCallback(
    (customerId, type, note, followUpDate) => {
      if (!can.log) return false
      const entry: HistoryEntry = {
        id: crypto.randomUUID(),
        customerId,
        staffId: user.id,
        type,
        note: note.trim(),
        followUpDate: followUpDate || undefined,
        at: new Date().toISOString(),
      }
      dispatch({ type: 'log', entry })
      setNow(Date.now())
      return true
    },
    [can.log, user.id],
  )

  const reassign: Store['reassign'] = useCallback(
    (customerId, toRepId) => {
      const from = state.assignments[customerId]
      if (!can.reassign || !from || from.repId === toRepId) return false
      const at = new Date().toISOString()
      dispatch({
        type: 'reassign',
        customerId,
        toRepId,
        assignedAt: at,
        entry: { id: crypto.randomUUID(), customerId, staffId: user.id, type: 'Reassigned', note: '', at, fromRepId: from.repId, toRepId },
      })
      setNow(Date.now())
      return true
    },
    [can.reassign, state.assignments, user.id],
  )

  const store: Store = {
    now,
    user,
    can,
    staff: STAFF,
    weights: state.weights,
    rows,
    history,
    getStaff,
    logAction,
    reassign,
    setUser: (id) => dispatch({ type: 'setUser', userId: id }),
    setWeights: (weights) => {
      if (can.editWeights) dispatch({ type: 'setWeights', weights })
    },
    resetDemo: () => {
      dispatch({ type: 'replace', state: { ...createSeedState(), currentUserId: state.currentUserId } })
      setNow(Date.now())
    },
  }
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside provider')
  return s
}

export const historyText = (e: HistoryEntry, getStaff: (id: string) => Staff) =>
  e.type === 'Reassigned'
    ? `Reassigned from ${getStaff(e.fromRepId!).name} to ${getStaff(e.toRepId!).name}`
    : e.type

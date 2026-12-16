import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react'
import { SYSTEM_SENDER, TEAM_THREAD } from './constants'
import { activeEscalation, respond, type EscalationAction } from './escalation'
import { getLead, isUnread, isSystem, parseMentions, unreadByThread, unreadTotal } from './messaging'
import type { MentionItem } from './today'
import { PERMISSIONS, type Permissions } from './permissions'
import { addComment, changeStatus, createIdea, ideaTitle, toEventView, toggleVote, toIdeaView, type IdeaDraft, type IdeaEventView, type IdeaView } from './ideas'
import { createSeedIdeas, createSeedMessages, createSeedState, SEED_CUSTOMERS, STAFF, type PersistedState } from './seed'
import { applyImport, latestImport, revertImport } from './importApply'
import type { ImportPlan } from './importMap'
import { analyzeCustomer, assessLikelihood, type Likelihood } from './scoring'
import { deriveStatus, lastTouch } from './status'
import type {
  Analysis,
  Assignment,
  Customer,
  EngagementStatus,
  Escalation,
  EscalationReason,
  EscalationUrgency,
  HistoryEntry,
  HistoryType,
  Idea,
  IdeaEvent,
  IdeaStatus,
  ImportRecord,
  Message,
  Staff,
  Weights,
} from './types'

const STORAGE_KEY = 'opportunity-navigator:v1'

type Action =
  | { type: 'log'; entry: HistoryEntry; messages: Message[] }
  | { type: 'reassign'; customerId: string; toRepId: string; entry: HistoryEntry; assignedAt: string; messages: Message[] }
  | { type: 'escalate'; escalation: Escalation; assignment: Assignment; entry: HistoryEntry; messages: Message[] }
  | { type: 'respond'; escalation: Escalation; assignment?: Assignment; entry: HistoryEntry; messages: Message[] }
  | { type: 'post'; message: Message }
  | { type: 'idea:add'; idea: Idea; event: IdeaEvent; messages: Message[] }
  | { type: 'idea:update'; idea: Idea; event?: IdeaEvent; messages: Message[] }
  | { type: 'idea:seen'; userId: string; ideaId: string; at: string }
  | { type: 'read'; userId: string; threadId: string; at: string }
  | { type: 'setUser'; userId: string }
  | { type: 'setWeights'; weights: Weights }
  | { type: 'import'; plan: ImportPlan; record: ImportRecord; assigneeId: string; message: Message }
  | { type: 'undoImport'; importId: string; at: string; message: Message }
  | { type: 'replace'; state: PersistedState }

function reducer(state: PersistedState, a: Action): PersistedState {
  switch (a.type) {
    case 'log':
      return { ...state, history: [...state.history, a.entry], messages: [...state.messages, ...a.messages] } // append-only
    case 'reassign':
      return {
        ...state,
        history: [...state.history, a.entry],
        messages: [...state.messages, ...a.messages],
        assignments: { ...state.assignments, [a.customerId]: { repId: a.toRepId, assignedAt: a.assignedAt } },
      }
    case 'escalate':
      return {
        ...state,
        history: [...state.history, a.entry],
        messages: [...state.messages, ...a.messages],
        escalations: [...state.escalations, a.escalation],
        assignments: { ...state.assignments, [a.escalation.customerId]: a.assignment },
      }
    case 'respond':
      return {
        ...state,
        history: [...state.history, a.entry],
        messages: [...state.messages, ...a.messages],
        escalations: state.escalations.map((e) => (e.id === a.escalation.id ? a.escalation : e)),
        assignments: a.assignment ? { ...state.assignments, [a.escalation.customerId]: a.assignment } : state.assignments,
      }
    case 'post':
      return { ...state, messages: [...state.messages, a.message] }
    case 'idea:add':
      return { ...state, ideas: [...state.ideas, a.idea], ideaLog: [...state.ideaLog, a.event], messages: [...state.messages, ...a.messages] }
    case 'idea:update':
      return {
        ...state,
        ideas: state.ideas.map((i) => (i.id === a.idea.id ? a.idea : i)),
        ideaLog: a.event ? [...state.ideaLog, a.event] : state.ideaLog,
        messages: [...state.messages, ...a.messages],
      }
    case 'idea:seen':
      return { ...state, ideaSeen: { ...state.ideaSeen, [a.userId]: { ...state.ideaSeen[a.userId], [a.ideaId]: a.at } } }
    case 'read':
      return { ...state, reads: { ...state.reads, [a.userId]: { ...state.reads[a.userId], [a.threadId]: a.at } } }
    case 'setUser':
      return { ...state, currentUserId: a.userId }
    case 'setWeights':
      return { ...state, weights: a.weights }
    case 'import':
      return { ...applyImport(state, a.plan, a.record, a.assigneeId), messages: [...state.messages, a.message] }
    case 'undoImport': {
      const next = revertImport(state, a.importId, a.at)
      return next === state ? state : { ...next, messages: [...next.messages, a.message] }
    }
    case 'replace':
      return a.state
  }
}

function load(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState
      if (parsed.version === 1 && Array.isArray(parsed.history) && parsed.assignments && parsed.weights) {
        // State saved before messaging, escalation or ideas existed: fill in the new parts.
        const seedIdeas = createSeedIdeas()
        return {
          ...parsed,
          ideas: Array.isArray(parsed.ideas) ? parsed.ideas : seedIdeas.ideas,
          ideaLog: Array.isArray(parsed.ideaLog) ? parsed.ideaLog : seedIdeas.ideaLog,
          ideaSeen: parsed.ideaSeen ?? {},
          messages: Array.isArray(parsed.messages) ? parsed.messages : createSeedMessages(),
          escalations: Array.isArray(parsed.escalations) ? parsed.escalations : [],
          reads: parsed.reads ?? {},
          customers: Array.isArray(parsed.customers) ? parsed.customers : SEED_CUSTOMERS.map((c) => ({ ...c })),
          imports: Array.isArray(parsed.imports) ? parsed.imports : [],
        }
      }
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
  likelihood: Likelihood
  /** The open (Pending or Accepted) escalation, if any. */
  escalation?: Escalation
  /** Who raised the open escalation. */
  raisedBy?: Staff
}

interface Store {
  now: number
  user: Staff
  can: Permissions
  staff: Staff[]
  lead: Staff
  weights: Weights
  /** Every customer: the 7 from the PDF plus anything imported. */
  customers: Customer[]
  customerName: (id: string) => string
  /** Imports, newest first. */
  imports: ImportRecord[]
  /** The newest import that can still be undone. */
  undoableImport?: ImportRecord
  importCustomers: (fileName: string, plan: ImportPlan) => { id: string; added: number; updated: number; high: number } | null
  undoImport: (importId: string) => boolean
  rows: Row[]
  history: HistoryEntry[] // newest first, all customers
  assignments: Record<string, Assignment>
  escalations: Escalation[] // newest first
  messages: Message[] // oldest first
  unread: { total: number; byThread: Record<string, number> }
  /** Unread messages that @mention the active user (newest first). */
  unreadMentions: MentionItem[]
  /** Escalations waiting for the lead's first response. */
  pendingEscalations: number
  /** Ideas as the active user may see them. Anonymous authors are never included. */
  ideas: IdeaView[]
  ideaEvents: IdeaEventView[] // newest first
  /** Status changes the active user has not seen yet on their own ideas. */
  ideaNotices: number
  getStaff: (id: string) => Staff
  logAction: (customerId: string, type: HistoryType, note: string, followUpDate?: string) => boolean
  reassign: (customerId: string, toRepId: string) => boolean
  escalate: (customerId: string, reason: EscalationReason, urgency: EscalationUrgency, note: string) => boolean
  respondToEscalation: (escalationId: string, action: EscalationAction, note: string) => boolean
  postMessage: (threadId: string, text: string) => boolean
  submitIdea: (draft: IdeaDraft) => boolean
  toggleIdeaVote: (ideaId: string) => boolean
  commentOnIdea: (ideaId: string, text: string) => boolean
  setIdeaStatus: (ideaId: string, status: IdeaStatus, reason: string) => boolean
  dismissIdeaNotice: (ideaId: string) => void
  markThreadRead: (threadId: string) => void
  setUser: (id: string) => void
  setWeights: (w: Weights) => void
  resetDemo: () => void
}

const Ctx = createContext<Store | null>(null)

const sysMessage = (threadId: string, actorId: string, text: string, mentions: string[] = []): Message => ({
  id: crypto.randomUUID(),
  threadId,
  senderId: SYSTEM_SENDER,
  actorId,
  text,
  at: new Date().toISOString(),
  mentions,
})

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
  // Cross-tab sync: the "live" feel of this demo. It is the same browser only, not multi-user.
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
  const lead = getLead(STAFF)

  const history = useMemo(() => [...state.history].sort((a, b) => b.at.localeCompare(a.at)), [state.history])
  const escalations = useMemo(() => [...state.escalations].sort((a, b) => b.at.localeCompare(a.at)), [state.escalations])

  const rows = useMemo<Row[]>(() => {
    return state.customers.map((c) => {
      const analysis = analyzeCustomer(c, state.weights)
      const assignment = state.assignments[c.id]
      const h = history.filter((e) => e.customerId === c.id)
      const escalation = activeEscalation(state.escalations, c.id)
      return {
        analysis,
        assignment,
        rep: getStaff(assignment.repId),
        status: deriveStatus(h, assignment.assignedAt, now, escalation),
        history: h,
        lastTouch: lastTouch(h),
        likelihood: assessLikelihood(analysis, h),
        escalation,
        raisedBy: escalation ? getStaff(escalation.raisedBy) : undefined,
      }
    }).sort((a, b) => b.analysis.scores.overall - a.analysis.scores.overall)
  }, [state.customers, state.weights, state.assignments, state.escalations, history, now, getStaff])

  // Customer threads that matter to the active user: accounts they own, or escalations they raised or lead.
  const involved = useMemo(() => {
    const ids = new Set<string>()
    for (const [id, a] of Object.entries(state.assignments)) if (a.repId === user.id) ids.add(id)
    for (const e of state.escalations) if (e.raisedBy === user.id || e.leadId === user.id) ids.add(e.customerId)
    return ids
  }, [state.assignments, state.escalations, user.id])

  const unread = useMemo(() => {
    const byThread = unreadByThread(state.messages, user.id, state.reads[user.id] ?? {}, involved)
    return { byThread, total: unreadTotal(byThread) }
  }, [state.messages, state.reads, user.id, involved])

  const unreadMentions = useMemo<MentionItem[]>(() => {
    const seen = state.reads[user.id] ?? {}
    return state.messages
      .filter((m) => m.mentions.includes(user.id) && isUnread(m, user.id, seen, involved))
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((m) => ({ id: m.id, threadId: m.threadId, fromName: isSystem(m) ? getStaff(m.actorId ?? '').name : getStaff(m.senderId).name, text: m.text, at: m.at }))
  }, [state.messages, state.reads, user.id, involved, getStaff])

  const pendingEscalations = state.escalations.filter((e) => e.status === 'Pending').length

  const ideas = useMemo(
    () => state.ideas.map((i) => toIdeaView(i, user.id, state.ideaSeen[user.id] ?? {}, (id) => getStaff(id).name)),
    [state.ideas, state.ideaSeen, user.id, getStaff],
  )
  const ideaEvents = useMemo(
    () => [...state.ideaLog].sort((a, b) => b.at.localeCompare(a.at)).map((e) => toEventView(e, (id) => getStaff(id).name)),
    [state.ideaLog, getStaff],
  )
  const ideaNotices = ideas.filter((i) => i.notice).length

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
      const text = type === 'Quote opened' ? `${user.name} opened the Instant Quote form.` : `${user.name} logged: ${type}${entry.note ? ` (${entry.note})` : ''}.`
      dispatch({ type: 'log', entry, messages: [sysMessage(customerId, user.id, text)] })
      setNow(Date.now())
      return true
    },
    [can.log, user.id, user.name],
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
        messages: [sysMessage(customerId, user.id, `${user.name} reassigned this account from ${getStaff(from.repId).name} to ${getStaff(toRepId).name}.`, [toRepId])],
      })
      setNow(Date.now())
      return true
    },
    [can.reassign, state.assignments, user.id, user.name, getStaff],
  )

  const escalate: Store['escalate'] = useCallback(
    (customerId, reason, urgency, note) => {
      const current = state.assignments[customerId]
      if (!can.escalate || !current || !note.trim() || activeEscalation(state.escalations, customerId)) return false
      const at = new Date().toISOString()
      const escalation: Escalation = {
        id: crypto.randomUUID(),
        customerId,
        raisedBy: user.id,
        originalRepId: current.repId,
        leadId: lead.id,
        reason,
        urgency,
        note: note.trim(),
        at,
        status: 'Pending',
      }
      dispatch({
        type: 'escalate',
        escalation,
        assignment: { repId: lead.id, assignedAt: at },
        entry: {
          id: crypto.randomUUID(),
          customerId,
          staffId: user.id,
          type: 'Escalated',
          note: `${reason} (${urgency}): ${escalation.note}`,
          at,
          fromRepId: current.repId,
          toRepId: lead.id,
          escalationId: escalation.id,
        },
        messages: [sysMessage(customerId, user.id, `${user.name} escalated this account to ${lead.name}. Reason: ${reason}. Urgency: ${urgency}. ${escalation.note}`, [lead.id])],
      })
      setNow(Date.now())
      return true
    },
    [can.escalate, state.assignments, state.escalations, user.id, user.name, lead],
  )

  const respondToEscalation: Store['respondToEscalation'] = useCallback(
    (escalationId, action, note) => {
      const e = state.escalations.find((x) => x.id === escalationId)
      if (!can.manageEscalations || !e) return false
      const updated = respond(e, action, user.id, note, Date.now())
      if (!updated) return false
      const at = updated.respondedAt!
      const back = action !== 'accept'
      const type = action === 'accept' ? 'Escalation accepted' : action === 'sendBack' ? 'Sent back with guidance' : 'Escalation resolved'
      const original = getStaff(e.originalRepId)
      const text =
        action === 'accept'
          ? `${user.name} accepted the escalation.`
          : action === 'sendBack'
            ? `${user.name} sent this back to ${original.name} with guidance: ${updated.responseNote}`
            : `${user.name} resolved the escalation: ${updated.responseNote}. The account returns to ${original.name}.`
      dispatch({
        type: 'respond',
        escalation: updated,
        assignment: back ? { repId: e.originalRepId, assignedAt: at } : undefined,
        entry: {
          id: crypto.randomUUID(),
          customerId: e.customerId,
          staffId: user.id,
          type,
          note: updated.responseNote ?? '',
          at,
          fromRepId: back ? user.id : undefined,
          toRepId: back ? e.originalRepId : undefined,
          escalationId: e.id,
        },
        messages: [sysMessage(e.customerId, user.id, text, [e.raisedBy, e.originalRepId])],
      })
      setNow(Date.now())
      return true
    },
    [can.manageEscalations, state.escalations, user.id, user.name, getStaff],
  )

  const postMessage: Store['postMessage'] = useCallback(
    (threadId, text) => {
      const body = text.trim()
      if (!can.message || !body) return false
      dispatch({
        type: 'post',
        message: { id: crypto.randomUUID(), threadId, senderId: user.id, text: body, at: new Date().toISOString(), mentions: parseMentions(body, STAFF) },
      })
      return true
    },
    [can.message, user.id],
  )

  const submitIdea: Store['submitIdea'] = useCallback(
    (draft) => {
      if (!can.ideas) return false
      const made = createIdea(draft, user.id, crypto.randomUUID(), Date.now())
      if (!made) return false
      const { idea, event } = made
      // The Team channel never shows the author of an anonymous idea.
      const who = idea.anonymous ? 'Someone posted an idea anonymously' : `${user.name} shared an idea`
      const text = `${who}: "${ideaTitle(idea.problem)}" (${idea.category}, ${idea.impact} impact). See the Ideas page.`
      dispatch({ type: 'idea:add', idea, event, messages: [{ ...sysMessage(TEAM_THREAD, user.id, text) }] })
      return true
    },
    [can.ideas, user.id, user.name],
  )

  const toggleIdeaVote: Store['toggleIdeaVote'] = useCallback(
    (ideaId) => {
      const idea = state.ideas.find((i) => i.id === ideaId)
      if (!can.ideas || !idea) return false
      dispatch({ type: 'idea:update', idea: toggleVote(idea, user.id), messages: [] })
      return true
    },
    [can.ideas, state.ideas, user.id],
  )

  const commentOnIdea: Store['commentOnIdea'] = useCallback(
    (ideaId, text) => {
      const idea = state.ideas.find((i) => i.id === ideaId)
      if (!can.ideas || !idea) return false
      const updated = addComment(idea, { id: crypto.randomUUID(), staffId: user.id, text, at: new Date().toISOString() })
      if (!updated) return false
      dispatch({ type: 'idea:update', idea: updated, messages: [] })
      return true
    },
    [can.ideas, state.ideas, user.id],
  )

  const setIdeaStatus: Store['setIdeaStatus'] = useCallback(
    (ideaId, status, reason) => {
      const idea = state.ideas.find((i) => i.id === ideaId)
      if (!can.manageIdeas || !idea) return false
      const result = changeStatus(idea, user, status, reason, Date.now())
      if (!result) return false
      const why = result.idea.statusReason
      const text = `${user.name} moved the idea "${ideaTitle(idea.problem)}" to ${status}${why ? `: ${why}${/[.!?]$/.test(why) ? '' : '.'}` : '.'}`
      // An anonymous idea's author is never mentioned, so the feed cannot reveal them.
      const mentions = idea.anonymous || idea.authorId === user.id ? [] : [idea.authorId]
      dispatch({ type: 'idea:update', idea: result.idea, event: result.event, messages: [sysMessage(TEAM_THREAD, user.id, text, mentions)] })
      return true
    },
    [can.manageIdeas, state.ideas, user],
  )

  const dismissIdeaNotice = useCallback(
    (ideaId: string) => dispatch({ type: 'idea:seen', userId: user.id, ideaId, at: new Date().toISOString() }),
    [user.id],
  )

  const importCustomers: Store['importCustomers'] = useCallback(
    (fileName, plan) => {
      if (!can.importData || plan.add.length + plan.update.length === 0) return null
      const at = new Date().toISOString()
      const record: ImportRecord = {
        id: crypto.randomUUID(), staffId: user.id, fileName, at,
        added: plan.add.map((c) => c.id), updated: plan.update.map((u) => u.before), skipped: plan.skipped, invalid: plan.invalid,
      }
      const high = [...plan.add, ...plan.update.map((u) => u.after)].filter((c) => analyzeCustomer(c, state.weights).priority === 'High').length
      const parts = [plan.add.length ? `${plan.add.length} added` : '', plan.update.length ? `${plan.update.length} updated` : ''].filter(Boolean).join(', ')
      dispatch({ type: 'import', plan, record, assigneeId: user.id, message: sysMessage(TEAM_THREAD, user.id, `${user.name} imported customers from ${fileName} (${parts}).`) })
      setNow(Date.now())
      return { id: record.id, added: plan.add.length, updated: plan.update.length, high }
    },
    [can.importData, user.id, user.name, state.weights],
  )

  const undoImport: Store['undoImport'] = useCallback(
    (importId) => {
      const rec = state.imports.find((i) => i.id === importId)
      if (!can.importData || !rec || latestImport(state.imports)?.id !== importId) return false
      dispatch({ type: 'undoImport', importId, at: new Date().toISOString(), message: sysMessage(TEAM_THREAD, user.id, `${user.name} undid the import of ${rec.fileName}.`) })
      setNow(Date.now())
      return true
    },
    [can.importData, state.imports, user.id, user.name],
  )

  const markThreadRead = useCallback(
    (threadId: string) => {
      if (!unread.byThread[threadId]) return // nothing new: avoids a render loop
      dispatch({ type: 'read', userId: user.id, threadId, at: new Date().toISOString() })
    },
    [unread.byThread, user.id],
  )

  const store: Store = {
    now,
    user,
    can,
    staff: STAFF,
    lead,
    weights: state.weights,
    customers: state.customers,
    customerName: (id) => state.customers.find((c) => c.id === id)?.name ?? id,
    imports: [...state.imports].reverse(),
    undoableImport: latestImport(state.imports),
    importCustomers,
    undoImport,
    rows,
    history,
    assignments: state.assignments,
    escalations,
    messages: state.messages,
    unread,
    unreadMentions,
    pendingEscalations,
    ideas,
    ideaEvents,
    ideaNotices,
    getStaff,
    logAction,
    reassign,
    escalate,
    respondToEscalation,
    postMessage,
    submitIdea,
    toggleIdeaVote,
    commentOnIdea,
    setIdeaStatus,
    dismissIdeaNotice,
    markThreadRead,
    setUser: (id) => dispatch({ type: 'setUser', userId: id }),
    setWeights: (weights) => {
      if (can.editWeights) dispatch({ type: 'setWeights', weights })
    },
    resetDemo: () => {
      // Replaces everything, including messages, read state and escalations.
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

export const historyText = (e: HistoryEntry, getStaff: (id: string) => Staff) => {
  if (e.type === 'Reassigned') return `Reassigned from ${getStaff(e.fromRepId!).name} to ${getStaff(e.toRepId!).name}`
  if (e.escalationId && e.toRepId) {
    if (e.type === 'Escalated') return `Escalated to ${getStaff(e.toRepId).name}`
    if (e.type === 'Sent back with guidance') return `Sent back to ${getStaff(e.toRepId).name} with guidance`
  }
  if (e.type === 'Escalation resolved' && e.toRepId) return `Escalation resolved, returned to ${getStaff(e.toRepId).name}`
  return e.type
}

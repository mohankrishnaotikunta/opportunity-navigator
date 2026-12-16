import type { Idea, IdeaCategory, IdeaComment, IdeaEvent, IdeaImpact, IdeaStatus, Staff } from './types'

export const IMPACT_RANK: Record<IdeaImpact, number> = { High: 3, Medium: 2, Low: 1 }
/** Moving to these statuses needs a short reason. */
export const REASON_REQUIRED: IdeaStatus[] = ['Done', 'Declined']
export const isLead = (s: Staff) => s.role === 'Sales Manager'

export const ideaTitle = (problem: string, max = 70) => {
  const t = problem.trim().replace(/\s+/g, ' ')
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

// ---------- submitting ----------
export interface IdeaDraft {
  problem: string
  solution: string
  category: IdeaCategory
  impact: IdeaImpact
  customerId?: string
  anonymous: boolean
}

export function validateDraft(d: Pick<IdeaDraft, 'problem' | 'solution'>): { problem?: string; solution?: string } {
  const errors: { problem?: string; solution?: string } = {}
  if (!d.problem.trim()) errors.problem = 'Describe the problem.'
  if (!d.solution.trim()) errors.solution = 'Describe your idea for a solution.'
  return errors
}

export function createIdea(d: IdeaDraft, authorId: string, id: string, now: number): { idea: Idea; event: IdeaEvent } | null {
  if (Object.keys(validateDraft(d)).length) return null
  const at = new Date(now).toISOString()
  const idea: Idea = {
    id,
    authorId,
    anonymous: d.anonymous,
    problem: d.problem.trim(),
    solution: d.solution.trim(),
    category: d.category,
    impact: d.impact,
    customerId: d.customerId || undefined,
    at,
    status: 'New',
    votes: [],
    comments: [],
  }
  return { idea, event: { id: `${id}-submitted`, ideaId: id, staffId: authorId, type: 'Idea submitted', note: '', at, anonymous: d.anonymous } }
}

// ---------- votes and comments ----------
/** One vote per person: voting again removes the vote. */
export function toggleVote(idea: Idea, staffId: string): Idea {
  const votes = idea.votes.includes(staffId) ? idea.votes.filter((v) => v !== staffId) : [...idea.votes, staffId]
  return { ...idea, votes }
}

export function addComment(idea: Idea, comment: IdeaComment): Idea | null {
  if (!comment.text.trim()) return null
  return { ...idea, comments: [...idea.comments, { ...comment, text: comment.text.trim() }] }
}

// ---------- status ----------
/**
 * Only the lead can change status, a different status must be chosen, and Done or Declined need a reason.
 * Returns the updated idea and its log event, or null when the change is not allowed.
 */
export function changeStatus(idea: Idea, actor: Staff, status: IdeaStatus, reason: string, now: number): { idea: Idea; event: IdeaEvent } | null {
  if (!isLead(actor)) return null
  if (status === idea.status) return null
  const trimmed = reason.trim()
  if (REASON_REQUIRED.includes(status) && !trimmed) return null
  const at = new Date(now).toISOString()
  return {
    idea: { ...idea, status, statusReason: trimmed || undefined, statusChangedAt: at, statusChangedBy: actor.id },
    event: {
      id: `${idea.id}-${now}`,
      ideaId: idea.id,
      staffId: actor.id,
      type: REASON_REQUIRED.includes(status) ? 'Idea decision' : 'Idea status changed',
      note: `${idea.status} → ${status}${trimmed ? `: ${trimmed}` : ''}`,
      at,
    },
  }
}

// ---------- what the UI is allowed to see ----------
/** An idea as a given viewer may see it. It deliberately has no authorId. */
export interface IdeaView {
  id: string
  problem: string
  solution: string
  category: IdeaCategory
  impact: IdeaImpact
  customerId?: string
  at: string
  status: IdeaStatus
  statusReason?: string
  statusChangedAt?: string
  statusChangedBy?: string
  /** "Anonymous" for anonymous ideas, for everyone including the lead. The author sees "Anonymous (you)". */
  authorLabel: string
  anonymous: boolean
  mine: boolean
  votes: number
  voted: boolean
  comments: IdeaComment[]
  sample: boolean
  /** The author has an unseen status change. */
  notice: boolean
}

export function toIdeaView(idea: Idea, viewerId: string, seen: Record<string, string>, nameOf: (id: string) => string): IdeaView {
  const mine = idea.authorId === viewerId
  const changedByOther = !!idea.statusChangedAt && idea.statusChangedBy !== idea.authorId
  const unseen = !seen[idea.id] || (idea.statusChangedAt ?? '') > seen[idea.id]
  return {
    id: idea.id,
    problem: idea.problem,
    solution: idea.solution,
    category: idea.category,
    impact: idea.impact,
    customerId: idea.customerId,
    at: idea.at,
    status: idea.status,
    statusReason: idea.statusReason,
    statusChangedAt: idea.statusChangedAt,
    statusChangedBy: idea.statusChangedBy,
    authorLabel: idea.anonymous ? (mine ? 'Anonymous (you)' : 'Anonymous') : nameOf(idea.authorId),
    anonymous: idea.anonymous,
    mine,
    votes: idea.votes.length,
    voted: idea.votes.includes(viewerId),
    comments: idea.comments,
    sample: !!idea.sample,
    notice: mine && changedByOther && unseen,
  }
}

export interface IdeaEventView {
  id: string
  ideaId: string
  type: IdeaEvent['type']
  note: string
  at: string
  /** "Anonymous" when an anonymous idea was submitted. */
  actorLabel: string
}

export const toEventView = (e: IdeaEvent, nameOf: (id: string) => string): IdeaEventView => ({
  id: e.id,
  ideaId: e.ideaId,
  type: e.type,
  note: e.note,
  at: e.at,
  actorLabel: e.type === 'Idea submitted' && e.anonymous ? 'Anonymous' : nameOf(e.staffId),
})

// ---------- board ----------
export type IdeaSort = 'votes' | 'newest' | 'impact'

export interface IdeaFilters {
  status: IdeaStatus | ''
  category: IdeaCategory | ''
  /** A customer id, or '' for any. */
  customerId: string
  mineOnly: boolean
}

export const filterIdeas = (ideas: IdeaView[], f: IdeaFilters) =>
  ideas.filter((i) => (!f.status || i.status === f.status) && (!f.category || i.category === f.category) && (!f.customerId || i.customerId === f.customerId) && (!f.mineOnly || i.mine))

export function sortIdeas(ideas: IdeaView[], sort: IdeaSort): IdeaView[] {
  const byNewest = (a: IdeaView, b: IdeaView) => b.at.localeCompare(a.at)
  const cmp: Record<IdeaSort, (a: IdeaView, b: IdeaView) => number> = {
    votes: (a, b) => b.votes - a.votes || byNewest(a, b),
    newest: byNewest,
    impact: (a, b) => IMPACT_RANK[b.impact] - IMPACT_RANK[a.impact] || b.votes - a.votes || byNewest(a, b),
  }
  return [...ideas].sort(cmp[sort])
}

export function ideaStats(ideas: IdeaView[]) {
  const count = <T extends string>(keys: readonly T[], f: (i: IdeaView) => T) => keys.map((k) => ({ key: k, count: ideas.filter((i) => f(i) === k).length }))
  return {
    byStatus: count(['New', 'Under review', 'Planned', 'Done', 'Declined'] as const, (i) => i.status),
    byCategory: count(['Process', 'Product or pricing', 'Customer approach', 'Tool or app improvement', 'Other'] as const, (i) => i.category),
    top: sortIdeas(ideas, 'votes').filter((i) => i.votes > 0).slice(0, 3),
  }
}

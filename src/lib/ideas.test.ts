import { describe, expect, it } from 'vitest'
import { addComment, changeStatus, createIdea, filterIdeas, ideaStats, sortIdeas, toEventView, toggleVote, toIdeaView, validateDraft, type IdeaDraft } from './ideas'
import { createSeedIdeas, createSeedState, STAFF } from './seed'
import type { Idea } from './types'

const NOW = new Date(2026, 5, 15, 12).getTime()
const staff = (id: string) => STAFF.find((s) => s.id === id)!
const nameOf = (id: string) => staff(id).name
const draft = (over: Partial<IdeaDraft> = {}): IdeaDraft => ({
  problem: 'Reps lose track of renewals', solution: 'Add a reminder', category: 'Process', impact: 'Medium', anonymous: false, ...over,
})
const make = (over: Partial<IdeaDraft> = {}, authorId = 'priya') => createIdea(draft(over), authorId, 'i1', NOW)!

describe('submitting', () => {
  it('requires a problem and a solution', () => {
    expect(validateDraft({ problem: '  ', solution: '' })).toEqual({ problem: 'Describe the problem.', solution: 'Describe your idea for a solution.' })
    expect(createIdea(draft({ problem: '' }), 'priya', 'x', NOW)).toBeNull()
    expect(createIdea(draft({ solution: ' ' }), 'priya', 'x', NOW)).toBeNull()
  })
  it('creates a New idea with a submission event', () => {
    const { idea, event } = make({ customerId: 'atlas' })
    expect(idea).toMatchObject({ status: 'New', votes: [], comments: [], customerId: 'atlas' })
    expect(event).toMatchObject({ type: 'Idea submitted', staffId: 'priya', ideaId: 'i1' })
  })
  it('treats an empty related customer as none', () => {
    expect(make({ customerId: '' }).idea.customerId).toBeUndefined()
  })
})

describe('vote toggling', () => {
  it('adds a vote, then removes it on the second click', () => {
    const { idea } = make()
    const once = toggleVote(idea, 'marcus')
    expect(once.votes).toEqual(['marcus'])
    expect(toggleVote(once, 'marcus').votes).toEqual([])
  })
  it('allows only one vote per person and counts different people', () => {
    let idea = make().idea
    idea = toggleVote(toggleVote(idea, 'marcus'), 'elena')
    expect(idea.votes).toHaveLength(2)
    idea = toggleVote(idea, 'marcus')
    expect(idea.votes).toEqual(['elena'])
  })
  it('does not mutate the original', () => {
    const { idea } = make()
    toggleVote(idea, 'marcus')
    expect(idea.votes).toEqual([])
  })
  it('shows whether the viewer voted', () => {
    const idea = toggleVote(make().idea, 'marcus')
    expect(toIdeaView(idea, 'marcus', {}, nameOf)).toMatchObject({ votes: 1, voted: true })
    expect(toIdeaView(idea, 'elena', {}, nameOf)).toMatchObject({ votes: 1, voted: false })
  })
})

describe('comments', () => {
  it('adds a trimmed comment and ignores an empty one', () => {
    const { idea } = make()
    const c = { id: 'c1', staffId: 'marcus', text: '  great  ', at: new Date(NOW).toISOString() }
    expect(addComment(idea, c)!.comments[0].text).toBe('great')
    expect(addComment(idea, { ...c, text: '   ' })).toBeNull()
  })
})

describe('status changes are for the lead only', () => {
  const { idea } = make()
  it.each(['priya', 'marcus', 'elena', 'jordan', 'sam'])('%s cannot change status', (id) => {
    expect(changeStatus(idea, staff(id), 'Planned', '', NOW)).toBeNull()
  })
  it('the lead (Sales Manager) can', () => {
    const r = changeStatus(idea, staff('dana'), 'Planned', '', NOW)!
    expect(r.idea).toMatchObject({ status: 'Planned', statusChangedBy: 'dana' })
    expect(r.event).toMatchObject({ type: 'Idea status changed', staffId: 'dana', note: 'New → Planned' })
  })
  it('Done and Declined need a short reason', () => {
    expect(changeStatus(idea, staff('dana'), 'Declined', '  ', NOW)).toBeNull()
    expect(changeStatus(idea, staff('dana'), 'Done', '', NOW)).toBeNull()
    const done = changeStatus(idea, staff('dana'), 'Done', 'Shipped in the last release', NOW)!
    expect(done.idea.statusReason).toBe('Shipped in the last release')
    expect(done.event.type).toBe('Idea decision')
    expect(done.event.note).toContain('Shipped in the last release')
  })
  it('does nothing when the status is unchanged', () => {
    expect(changeStatus(idea, staff('dana'), 'New', '', NOW)).toBeNull()
  })
  it('notifies the author of a change made by someone else, until they see it', () => {
    const changed = changeStatus(idea, staff('dana'), 'Planned', '', NOW)!.idea
    expect(toIdeaView(changed, 'priya', {}, nameOf).notice).toBe(true)
    expect(toIdeaView(changed, 'priya', { i1: changed.statusChangedAt! }, nameOf).notice).toBe(false)
    expect(toIdeaView(changed, 'marcus', {}, nameOf).notice).toBe(false)
    expect(toIdeaView(idea, 'priya', {}, nameOf).notice).toBe(false)
  })
})

describe('anonymous ideas', () => {
  const anon = make({ anonymous: true }).idea
  const named = make({ anonymous: false }).idea
  it('shows Anonymous to everyone, including the lead', () => {
    for (const viewer of ['marcus', 'dana', 'sam', 'jordan']) {
      expect(toIdeaView(anon, viewer, {}, nameOf).authorLabel).toBe('Anonymous')
    }
  })
  it('lets the author recognise their own', () => {
    const v = toIdeaView(anon, 'priya', {}, nameOf)
    expect(v.authorLabel).toBe('Anonymous (you)')
    expect(v.mine).toBe(true)
  })
  it('never exposes the author in what other viewers receive', () => {
    for (const viewer of ['marcus', 'dana', 'sam']) {
      const json = JSON.stringify(toIdeaView(anon, viewer, {}, nameOf))
      expect(json).not.toContain('priya')
      expect(json).not.toContain('Priya')
      expect(json).not.toContain('authorId')
    }
  })
  it('shows the name for a non-anonymous idea', () => {
    expect(toIdeaView(named, 'marcus', {}, nameOf).authorLabel).toBe('Priya Nair')
    expect(toIdeaView(named, 'marcus', {}, nameOf).mine).toBe(false)
  })
  it('hides the author in the visible log of the submission, but not the lead who changed status', () => {
    const { event } = make({ anonymous: true })
    expect(toEventView(event, nameOf).actorLabel).toBe('Anonymous')
    expect(JSON.stringify(toEventView(event, nameOf))).not.toContain('priya')
    const status = changeStatus(anon, staff('dana'), 'Planned', '', NOW)!.event
    expect(toEventView(status, nameOf).actorLabel).toBe('Dana Okafor')
    expect(toEventView(make({ anonymous: false }).event, nameOf).actorLabel).toBe('Priya Nair')
  })
})

describe('board filters, sorting and stats', () => {
  const ideas = createSeedIdeas(NOW).ideas
  const views = (viewer = 'priya') => ideas.map((i) => toIdeaView(i, viewer, {}, nameOf))
  const none = { status: '', category: '', customerId: '', mineOnly: false } as const
  it('filters by status, category, customer and my ideas', () => {
    expect(filterIdeas(views(), { ...none, status: 'Under review' })).toHaveLength(1)
    expect(filterIdeas(views(), { ...none, category: 'Process' }).map((i) => i.id)).toEqual(['idea-seed-2'])
    expect(filterIdeas(views(), { ...none, customerId: 'blueridge' })).toHaveLength(1)
    expect(filterIdeas(views('priya'), { ...none, mineOnly: true }).map((i) => i.id)).toEqual(['idea-seed-1'])
    expect(filterIdeas(views('elena'), { ...none, mineOnly: true }).map((i) => i.id)).toEqual(['idea-seed-3']) // her anonymous idea
    expect(filterIdeas(views('dana'), { ...none, mineOnly: true })).toEqual([])
  })
  it('sorts by votes, newest and impact', () => {
    expect(sortIdeas(views(), 'votes')[0].id).toBe('idea-seed-3')
    expect(sortIdeas(views(), 'newest')[0].id).toBe('idea-seed-2')
    expect(sortIdeas(views(), 'impact')[0].id).toBe('idea-seed-1')
  })
  it('summarises by status and category and picks the top 3 most upvoted', () => {
    const s = ideaStats(views())
    expect(s.byStatus.find((x) => x.key === 'New')!.count).toBe(2)
    expect(s.byStatus.find((x) => x.key === 'Done')!.count).toBe(0)
    expect(s.byCategory.reduce((a, b) => a + b.count, 0)).toBe(3)
    expect(s.top.map((i) => i.id)).toEqual(['idea-seed-3', 'idea-seed-1', 'idea-seed-2'])
  })
  it('marks seed ideas as sample data', () => {
    expect(views().every((v) => v.sample)).toBe(true)
  })
})

describe('seed state', () => {
  it('includes ideas and a log, and resets with the seed', () => {
    const s = createSeedState(NOW)
    expect(s.ideas).toHaveLength(3)
    expect(s.ideaLog.filter((e) => e.type === 'Idea submitted')).toHaveLength(3)
    expect(s.ideaSeen).toEqual({})
    const cloned: Idea[] = JSON.parse(JSON.stringify(s.ideas))
    expect(cloned[2].anonymous).toBe(true)
  })
})

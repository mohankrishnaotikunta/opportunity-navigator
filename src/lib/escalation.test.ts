import { describe, expect, it } from 'vitest'
import { activeEscalation, escalationDisplayStatus, isUnanswered, respond } from './escalation'
import { deriveStatus } from './status'
import type { Escalation } from './types'
import { getLead, isUnread, parseMentions, splitMentions, unreadByThread, unreadTotal } from './messaging'
import { STAFF } from './seed'
import type { Message } from './types'

const DAY = 86_400_000
const now = new Date(2026, 5, 15, 12).getTime()
const esc = (over: Partial<Escalation> = {}): Escalation => ({
  id: 'e1', customerId: 'atlas', raisedBy: 'priya', originalRepId: 'priya', leadId: 'dana',
  reason: 'Needs pricing approval', urgency: 'Normal', note: 'n', at: new Date(now - DAY).toISOString(), status: 'Pending', ...over,
})

describe('escalation lifecycle', () => {
  it('accept moves Pending to Accepted without a note', () => {
    expect(respond(esc(), 'accept', 'dana', '', now)).toMatchObject({ status: 'Accepted', respondedBy: 'dana' })
  })
  it('cannot accept twice', () => {
    expect(respond(esc({ status: 'Accepted' }), 'accept', 'dana', '', now)).toBeNull()
  })
  it('send back and resolve require a note', () => {
    expect(respond(esc(), 'sendBack', 'dana', '  ', now)).toBeNull()
    expect(respond(esc(), 'resolve', 'dana', '', now)).toBeNull()
    expect(respond(esc(), 'sendBack', 'dana', 'Offer 10% off', now)).toMatchObject({ status: 'Sent back', responseNote: 'Offer 10% off' })
    expect(respond(esc({ status: 'Accepted' }), 'resolve', 'dana', 'Done', now)).toMatchObject({ status: 'Resolved' })
  })
  it('cannot act on a closed escalation', () => {
    expect(respond(esc({ status: 'Resolved' }), 'resolve', 'dana', 'x', now)).toBeNull()
  })
  it('finds only the active escalation for a customer', () => {
    expect(activeEscalation([esc({ status: 'Resolved' })], 'atlas')).toBeUndefined()
    expect(activeEscalation([esc({ status: 'Resolved' }), esc({ id: 'e2' })], 'atlas')?.id).toBe('e2')
  })
})

describe('escalation status', () => {
  it('shows Escalated while the lead has time to respond', () => {
    expect(escalationDisplayStatus(esc(), now)).toBe('Escalated')
  })
  it('counts as Delayed after 2 days with no response', () => {
    const old = esc({ at: new Date(now - 2.5 * DAY).toISOString() })
    expect(isUnanswered(old, now)).toBe(true)
    expect(escalationDisplayStatus(old, now)).toBe('Delayed')
  })
  it('an accepted escalation is never Delayed', () => {
    expect(escalationDisplayStatus(esc({ status: 'Accepted', at: new Date(now - 5 * DAY).toISOString() }), now)).toBe('Escalated')
  })
  it('deriveStatus lets an active escalation win, and ignores closed ones', () => {
    const assigned = new Date(now - DAY).toISOString()
    expect(deriveStatus([], assigned, now, esc())).toBe('Escalated')
    expect(deriveStatus([], assigned, now, esc({ status: 'Resolved' }))).toBe('To approach')
  })
})

describe('mentions', () => {
  it('resolves @name and @lead', () => {
    expect(getLead(STAFF).id).toBe('dana')
    expect(parseMentions('Thanks @Marcus, cc @lead', STAFF).sort()).toEqual(['dana', 'marcus'])
  })
  it('ignores unknown names and dedupes', () => {
    expect(parseMentions('@nobody @lead @LEAD', STAFF)).toEqual(['dana'])
  })
  it('splits text into highlightable segments', () => {
    expect(splitMentions('hi @priya ok', STAFF)).toEqual([{ text: 'hi ' }, { text: '@priya', mention: 'priya' }, { text: ' ok' }])
  })
})

describe('unread', () => {
  const msg = (over: Partial<Message>): Message => ({ id: Math.random().toString(), threadId: 'team', senderId: 'marcus', text: '', at: new Date(now).toISOString(), mentions: [], ...over })
  it('counts team messages from others, not your own', () => {
    expect(isUnread(msg({}), 'priya', {}, new Set())).toBe(true)
    expect(isUnread(msg({ senderId: 'priya' }), 'priya', {}, new Set())).toBe(false)
  })
  it('ignores system messages caused by you', () => {
    expect(isUnread(msg({ senderId: 'system', actorId: 'priya', threadId: 'atlas' }), 'priya', {}, new Set(['atlas']))).toBe(false)
  })
  it('only counts customer threads you are involved in, unless mentioned', () => {
    const m = msg({ threadId: 'atlas' })
    expect(isUnread(m, 'elena', {}, new Set())).toBe(false)
    expect(isUnread(m, 'elena', {}, new Set(['atlas']))).toBe(true)
    expect(isUnread({ ...m, mentions: ['elena'] }, 'elena', {}, new Set())).toBe(true)
  })
  it('read state is per thread and per user', () => {
    const m = msg({})
    const later = new Date(now + 1000).toISOString()
    expect(isUnread(m, 'priya', { team: later }, new Set())).toBe(false)
    expect(isUnread(m, 'elena', {}, new Set())).toBe(true)
  })
  it('sums counts by thread', () => {
    const counts = unreadByThread([msg({}), msg({}), msg({ threadId: 'atlas', mentions: ['elena'] })], 'elena', {}, new Set())
    expect(counts).toEqual({ team: 2, atlas: 1 })
    expect(unreadTotal(counts)).toBe(3)
  })
})

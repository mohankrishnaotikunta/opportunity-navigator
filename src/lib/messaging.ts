import { SYSTEM_SENDER, TEAM_THREAD } from './constants'
import type { Message, Staff } from './types'

export const getLead = (staff: Staff[]): Staff => staff.find((s) => s.role === 'Sales Manager') ?? staff[0]

const firstName = (s: Staff) => s.name.split(' ')[0].toLowerCase()

/** Resolve one "@token" to a staff id. "@lead" is the Sales Manager; otherwise a first name. */
function resolveMention(token: string, staff: Staff[]): string | null {
  const t = token.toLowerCase()
  if (t === 'lead') return getLead(staff).id
  return staff.find((s) => firstName(s) === t)?.id ?? null
}

export interface Segment {
  text: string
  mention?: string
}

/** Splits text into plain and @mention segments so the UI can highlight mentions. */
export function splitMentions(text: string, staff: Staff[]): Segment[] {
  const out: Segment[] = []
  const re = /@([A-Za-z]+)/g
  let last = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const id = resolveMention(m[1], staff)
    if (!id) continue
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    out.push({ text: m[0], mention: id })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

export const parseMentions = (text: string, staff: Staff[]): string[] => [
  ...new Set(splitMentions(text, staff).flatMap((s) => (s.mention ? [s.mention] : []))),
]

export type LastRead = Record<string, string>

/**
 * Is this message unread for the user? Own messages (and system messages caused by the user) never are.
 * A thread counts for the user when it is the team channel, a customer they are involved in,
 * or when the message mentions them.
 */
export function isUnread(m: Message, userId: string, lastRead: LastRead, involved: Set<string>): boolean {
  if (m.senderId === userId || m.actorId === userId) return false
  const relevant = m.threadId === TEAM_THREAD || involved.has(m.threadId) || m.mentions.includes(userId)
  if (!relevant) return false
  const seen = lastRead[m.threadId]
  return !seen || m.at > seen
}

export function unreadByThread(messages: Message[], userId: string, lastRead: LastRead, involved: Set<string>) {
  const counts: Record<string, number> = {}
  for (const m of messages) if (isUnread(m, userId, lastRead, involved)) counts[m.threadId] = (counts[m.threadId] ?? 0) + 1
  return counts
}

export const unreadTotal = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0)

export const isSystem = (m: Message) => m.senderId === SYSTEM_SENDER

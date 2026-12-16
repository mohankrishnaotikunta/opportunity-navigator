import { useEffect, useRef, useState } from 'react'
import { TEAM_THREAD } from '../lib/constants'
import { formatDateTime, timeAgo } from '../lib/format'
import { isSystem, splitMentions } from '../lib/messaging'
import { DENIED_REASON } from '../lib/permissions'
import { SEED_CUSTOMERS } from '../lib/seed'
import { useStore } from '../lib/store'
import type { Message } from '../lib/types'
import { Avatar, btnPrimary, Gate, inputCls } from './ui'

export const SIMULATED_NOTE = 'Simulated chat: messages are stored in this browser only. It is not real-time multi-user messaging.'

const roleShort = (r: string) => (r === 'Read-only (Exec)' ? 'Exec' : r.replace('Sales ', ''))

function MessageItem({ m }: { m: Message }) {
  const { getStaff, staff, user, now } = useStore()
  if (isSystem(m))
    return (
      <li className="rounded-md bg-slate-50 px-3 py-1.5 text-center text-xs text-slate-600">
        <span className="sr-only">System message: </span>
        {m.text} <span className="text-slate-400" title={formatDateTime(m.at)}>· {timeAgo(m.at, now)}</span>
      </li>
    )
  const s = getStaff(m.senderId)
  const mine = s.id === user.id
  return (
    <li className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
      <Avatar staff={s} size={28} />
      <div className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${mine ? 'bg-indigo-50' : 'bg-slate-100'}`}>
        <p className="flex flex-wrap items-center gap-x-2 text-xs">
          <span className="font-semibold text-slate-800">{s.name}</span>
          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200">{roleShort(s.role)}</span>
          <span className="text-slate-500" title={formatDateTime(m.at)}>{timeAgo(m.at, now)}</span>
        </p>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-slate-800">
          {splitMentions(m.text, staff).map((seg, i) =>
            seg.mention ? (
              <mark key={i} className={`rounded px-1 font-medium ${seg.mention === user.id ? 'bg-amber-200 text-amber-950' : 'bg-indigo-100 text-indigo-900'}`}>{seg.text}</mark>
            ) : (
              <span key={i}>{seg.text}</span>
            ),
          )}
        </p>
      </div>
    </li>
  )
}

/** Messages plus composer for one thread. Used in the drawer and in the customer detail panel. */
export function ThreadView({ threadId, height = 'h-72' }: { threadId: string; height?: string }) {
  const { messages, postMessage, markThreadRead, can, unread } = useStore()
  const [text, setText] = useState('')
  const listRef = useRef<HTMLUListElement>(null)
  const items = messages.filter((m) => m.threadId === threadId).sort((a, b) => a.at.localeCompare(b.at))

  // Viewing a thread marks it read, including messages that arrive while it is open.
  useEffect(() => {
    markThreadRead(threadId)
  }, [threadId, unread.byThread, markThreadRead])
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [items.length, threadId])

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (postMessage(threadId, text)) setText('')
  }

  return (
    <div>
      <ul ref={listRef} aria-live="polite" aria-label="Messages" className={`${height} space-y-3 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3`}>
        {items.length === 0 ? <li className="text-center text-sm text-slate-500">No messages yet. Start the conversation.</li> : items.map((m) => <MessageItem key={m.id} m={m} />)}
      </ul>
      <form onSubmit={send} className="mt-2 flex gap-2">
        <Gate allowed={can.message} reason={DENIED_REASON.message}>
          <label className="flex-1">
            <span className="sr-only">Message</span>
            <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message. Use @name or @lead" maxLength={500} />
          </label>
        </Gate>
        <Gate allowed={can.message} reason={DENIED_REASON.message}>
          <button type="submit" className={btnPrimary} disabled={!text.trim()}>Send</button>
        </Gate>
      </form>
    </div>
  )
}

const Badge = ({ n, label }: { n: number; label: string }) =>
  n > 0 ? (
    <span aria-label={`${n} unread ${label}`} className="inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{n}</span>
  ) : null

export function ChatDrawer({ onClose, initialThread }: { onClose: () => void; initialThread: string | null }) {
  const { unread, messages, user } = useStore()
  const [thread, setThread] = useState<string | null>(initialThread)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[data-modal="true"]') && !document.querySelector('[aria-labelledby="panel-title"]')) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const last = (id: string) => messages.filter((m) => m.threadId === id).sort((a, b) => b.at.localeCompare(a.at))[0]
  const customers = [...SEED_CUSTOMERS].sort((a, b) => (last(b.id)?.at ?? '').localeCompare(last(a.id)?.at ?? ''))
  const title = thread === null ? 'Messages' : thread === TEAM_THREAD ? 'Team channel' : SEED_CUSTOMERS.find((c) => c.id === thread)?.name ?? thread

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-label="Team messages"
      className="fixed bottom-20 right-4 z-30 flex max-h-[80vh] md:bottom-4 md:max-h-[85vh] w-[400px] max-w-[calc(100vw-2rem)] flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl"
    >
      <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
        {thread !== null && (
          <button type="button" onClick={() => setThread(null)} aria-label="Back to threads" className="rounded-lg px-2 py-1 text-slate-600 hover:bg-slate-100">←</button>
        )}
        <h2 className="flex-1 truncate font-semibold text-slate-900">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close messages" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">✕</button>
      </div>
      <p className="border-b border-amber-100 bg-amber-50 px-4 py-1.5 text-xs text-amber-900">{SIMULATED_NOTE}</p>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {thread === null ? (
          <ul className="space-y-1">
            {[{ id: TEAM_THREAD, name: 'Team channel', sub: last(TEAM_THREAD)?.text }, ...customers.map((c) => ({ id: c.id, name: c.name, sub: last(c.id)?.text }))].map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => setThread(t.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{t.id === TEAM_THREAD ? '# ' : ''}{t.name}</span>
                    <span className="block truncate text-xs text-slate-500">{t.sub ?? 'No messages yet'}</span>
                  </span>
                  <Badge n={unread.byThread[t.id] ?? 0} label="messages" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ThreadView key={`${thread}-${user.id}`} threadId={thread} height="h-80" />
        )}
      </div>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { SEED_CUSTOMERS } from '../lib/seed'
import { timeAgo } from '../lib/format'
import { DENIED_REASON } from '../lib/permissions'
import { customersHref } from '../lib/routes'
import { historyText, useStore } from '../lib/store'
import { changeSummary, doneToday, generateTasks, needLine, type Task, type TaskKind, type TaskRow } from '../lib/today'
import type { EngagementStatus } from '../lib/types'
import { PipelineDonut } from './charts'
import { CheckIcon } from './icons'
import { DriftChip } from './Journey'
import { QuickLog } from './QuickLog'
import { Avatar, btnPrimary, btnSecondary, Gate, PRIORITY_STYLE } from './ui'

type Filter = 'all' | 'followup' | 'delayed' | 'escalated'
const KINDS: Record<Exclude<Filter, 'all'>, TaskKind[]> = {
  followup: ['followup'],
  delayed: ['delayed'],
  escalated: ['escalation', 'chase', 'waiting'],
}
const DONUT_STATUSES: EngagementStatus[] = ['To approach', 'Approached', 'Follow-up due', 'Delayed']
const customerName = (id?: string) => SEED_CUSTOMERS.find((c) => c.id === id)?.name ?? ''

function Tile({ value, label, hint, tone, active, onClick }: { value: number; label: string; hint: string; tone: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} title={hint} className={`rounded-2xl border-2 p-5 text-left shadow-sm transition hover:shadow-md ${tone} ${active ? 'ring-4 ring-indigo-300' : ''}`}>
      <span className="block text-5xl font-extrabold tabular-nums">{value}</span>
      <span className="mt-1 block text-base font-semibold">{label}</span>
    </button>
  )
}

function TaskItem({ t, onOpen, onDone, onChat }: { t: Task; onOpen: (id: string, task?: Task) => void; onDone: (t: Task) => void; onChat: (thread: string) => void }) {
  const { can, rows } = useStore()
  const analysis = rows.find((r) => r.analysis.customer.id === t.customerId)?.analysis
  const open = () => (t.threadId && !t.customerId ? onChat(t.threadId) : t.customerId && (t.doneMode === 'read' ? onChat(t.threadId ?? t.customerId) : onOpen(t.customerId, t)))
  const openLabel = t.kind === 'escalation' ? 'Respond' : t.kind === 'mention' ? 'Reply' : 'Open'
  const canDone = t.doneMode !== 'none' && t.kind !== 'waiting'
  return (
    <li className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {canDone ? (
        <Gate allowed={can.log || t.doneMode === 'read'} reason={DENIED_REASON.log}>
          <button type="button" role="checkbox" aria-checked={false} aria-label={`Mark done: ${t.action}`} onClick={() => onDone(t)} className="mt-1 h-7 w-7 shrink-0 rounded-lg border-2 border-slate-400 bg-white hover:border-indigo-600" />
        </Gate>
      ) : (
        <span aria-hidden className="mt-1 h-7 w-7 shrink-0 rounded-full border-2 border-dashed border-violet-300" />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-lg font-semibold leading-snug text-slate-900">{t.action}</p>
        <p className="mt-1 text-base text-slate-700">{t.reason}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
          {t.customerId && <span className="font-medium text-slate-800">{customerName(t.customerId)}</span>}
          {t.priority && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${PRIORITY_STYLE[t.priority]}`}>{t.priority} priority</span>}
          {analysis && <DriftChip analysis={analysis} mini />}
          {t.escalated && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">Escalated</span>}
          {t.minutes > 0 && <span>About {t.minutes} min</span>}
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
        <button type="button" className={btnSecondary} onClick={open}>{openLabel}</button>
        {canDone && (
          <Gate allowed={can.log || t.doneMode === 'read'} reason={DENIED_REASON.log}>
            <button type="button" className={btnPrimary} onClick={() => onDone(t)}>Done</button>
          </Gate>
        )}
      </div>
    </li>
  )
}

export function Today({ onOpen, onOpenChat }: { onOpen: (id: string, task?: Task) => void; onOpenChat: (thread: string) => void }) {
  const { user, rows, history, now, unreadMentions, getStaff, markThreadRead, can } = useStore()
  const [filter, setFilter] = useState<Filter>('all')
  const [logging, setLogging] = useState<Task | null>(null)

  const scope = user.role === 'Sales Rep' || user.role === 'Account Manager' ? 'mine' : 'all'
  const taskRows = useMemo<TaskRow[]>(
    () => rows.map((r) => ({ analysis: r.analysis, status: r.status, repId: r.rep.id, history: r.history, escalation: r.escalation })),
    [rows],
  )
  const input = { rows: taskRows, userId: user.id, scope, now, mentions: unreadMentions, nameOf: (id: string) => getStaff(id).name } as const
  const plan = useMemo(() => generateTasks(input), [taskRows, user.id, scope, now, unreadMentions]) // eslint-disable-line react-hooks/exhaustive-deps
  const everything = useMemo(() => generateTasks({ ...input, mode: 'all' }), [taskRows, user.id, scope, now, unreadMentions]) // eslint-disable-line react-hooks/exhaustive-deps

  const count = (f: Exclude<Filter, 'all'>) => everything.tasks.filter((t) => KINDS[f].includes(t.kind)).length
  const shown = filter === 'all' ? plan.tasks : everything.tasks.filter((t) => KINDS[filter].includes(t.kind)).slice(0, 7)

  const mine = scope === 'mine' ? rows.filter((r) => r.rep.id === user.id || r.escalation?.raisedBy === user.id) : rows
  const done = useMemo(() => doneToday(history, user.id, now), [history, user.id, now])
  const doneCustomers = [...new Set(done.map((d) => d.customerId))]
  const total = doneCustomers.length + plan.tasks.length
  const minutes = plan.tasks.reduce((n, t) => n + t.minutes, 0)
  const first = user.name.split(' ')[0]
  const replies = [
    ...everything.tasks.filter((t) => t.kind === 'escalation').map((t) => ({ id: t.id, text: `${customerName(t.customerId)}: ${t.reason}`, label: 'Respond', go: () => onOpen(t.customerId!) })),
    ...unreadMentions.slice(0, 3).map((m) => ({ id: m.id, text: `${m.fromName} mentioned you in ${m.threadId === 'team' ? 'the Team channel' : customerName(m.threadId)}: ${m.text.length > 90 ? `${m.text.slice(0, 89)}…` : m.text}`, label: 'Reply', go: () => onOpenChat(m.threadId) })),
  ]
  const recent = history.slice(0, 5)

  const onDone = (t: Task) => {
    if (t.doneMode === 'read' && t.threadId) markThreadRead(t.threadId)
    else setLogging(t)
  }
  const tone = {
    need: 'border-indigo-200 bg-indigo-50 text-indigo-900',
    follow: 'border-cyan-200 bg-cyan-50 text-cyan-900',
    late: 'border-rose-200 bg-rose-50 text-rose-900',
    esc: 'border-violet-200 bg-violet-50 text-violet-900',
  }

  return (
    <div className="space-y-6">
      <section aria-label="Summary">
        <h1 className="text-3xl font-extrabold leading-tight text-slate-900">{needLine(first, plan.customers, now)}</h1>
        <p className="mt-2 text-lg text-slate-700">{changeSummary(mine.map((r) => r.analysis))}</p>
        {!can.log && <p className="mt-2 text-sm text-slate-600">You have view-only access, so tasks cannot be marked done.</p>}
      </section>

      <section aria-label="Quick filters" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile value={plan.customers} label="Need action today" hint="Customers that need you today" tone={tone.need} active={filter === 'all'} onClick={() => setFilter('all')} />
        <Tile value={count('followup')} label="Follow-ups due" hint="You promised to get back to these customers" tone={tone.follow} active={filter === 'followup'} onClick={() => setFilter(filter === 'followup' ? 'all' : 'followup')} />
        <Tile value={count('delayed')} label="Delayed" hint="Overdue, or nobody has been in touch for over a week" tone={tone.late} active={filter === 'delayed'} onClick={() => setFilter(filter === 'delayed' ? 'all' : 'delayed')} />
        <Tile value={count('escalated')} label={can.manageEscalations ? 'Escalated to you' : 'Waiting on your lead'} hint="Customers where a team lead is involved" tone={tone.esc} active={filter === 'escalated'} onClick={() => setFilter(filter === 'escalated' ? 'all' : 'escalated')} />
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <section aria-labelledby="plan-h">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <h2 id="plan-h" className="text-xl font-bold text-slate-900">
                {filter === 'all' ? 'Your plan for today' : { followup: 'Follow-ups due', delayed: 'Delayed customers', escalated: 'Escalations' }[filter]}
              </h2>
              <p className="text-sm text-slate-600">
                {filter === 'all' ? (plan.total > plan.tasks.length ? `Top ${plan.tasks.length} of ${plan.total}. ` : '') + (minutes ? `About ${minutes} min in total` : '') : <button type="button" className="font-medium text-indigo-700 hover:underline" onClick={() => setFilter('all')}>Show the full plan</button>}
              </p>
            </div>
            {shown.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50 p-8 text-center">
                <p className="text-xl font-bold text-emerald-900">{done.length ? 'All done for today. Nice work.' : 'Nothing needs you right now.'}</p>
                <p className="mt-1 text-base text-emerald-800">{filter === 'all' ? 'New tasks appear here as customers act.' : 'There is nothing in this group.'}</p>
              </div>
            ) : (
              <ol aria-label="Tasks for today" className="space-y-3">
                {shown.map((t) => <TaskItem key={t.id} t={t} onOpen={onOpen} onDone={onDone} onChat={onOpenChat} />)}
              </ol>
            )}
          </section>

          <section aria-labelledby="done-h" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="done-h" className="text-xl font-bold text-slate-900">Done today</h2>
              <p className="text-base font-semibold text-slate-800">{doneCustomers.length} of {total} done</p>
            </div>
            <div role="progressbar" aria-label="Today's progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={doneCustomers.length} className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: total ? `${(doneCustomers.length / total) * 100}%` : '0%' }} />
            </div>
            {done.length === 0 ? (
              <p className="mt-3 text-base text-slate-600">Nothing yet. Tasks you finish show up here.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {done.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 text-base text-slate-800">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><CheckIcon size={16} /></span>
                    <span><span className="font-semibold">{customerName(e.customerId)}</span> · {historyText(e, getStaff)}{e.note ? ` · ${e.note}` : ''}</span>
                    <span className="ml-auto text-sm text-slate-500">{timeAgo(e.at, now)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-6 lg:col-span-4">
          <section aria-labelledby="happening-h" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 id="happening-h" className="text-xl font-bold text-slate-900">What's happening</h2>
            {replies.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <h3 className="text-sm font-bold uppercase tracking-wide text-amber-900">Needs your reply</h3>
                <ul className="mt-2 space-y-2">
                  {replies.map((r) => (
                    <li key={r.id} className="text-sm text-slate-900">
                      <p>{r.text}</p>
                      <button type="button" className="mt-1 font-semibold text-indigo-700 hover:underline" onClick={r.go}>{r.label} →</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {recent.length === 0 ? (
              <p className="mt-3 text-base text-slate-600">No activity yet today.</p>
            ) : (
              <ul aria-live="polite" className="mt-3 space-y-3">
                {recent.map((e) => {
                  const s = getStaff(e.staffId)
                  return (
                    <li key={e.id} className="flex gap-2 text-sm">
                      <Avatar staff={s} size={28} />
                      <div className="min-w-0">
                        <p className="text-slate-800"><span className="font-semibold">{s.name.split(' ')[0]}</span> · {historyText(e, getStaff)} · <button type="button" className="font-medium text-indigo-700 hover:underline" onClick={() => onOpen(e.customerId)}>{customerName(e.customerId)}</button></p>
                        <p className="text-xs text-slate-500">{timeAgo(e.at, now)}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            <a href="#/activity" className="mt-3 inline-block text-sm font-medium text-indigo-700 hover:underline">See all activity →</a>
          </section>

          <PipelineDonut
            rows={mine}
            statuses={DONUT_STATUSES}
            selected={null}
            onSelect={(s) => { if (s) window.location.hash = customersHref(s).slice(1) }}
            title="Where your customers stand"
            hint="Click a slice to see those customers."
          />
        </aside>
      </div>
      {logging && logging.customerId && <QuickLog customerId={logging.customerId} customerName={customerName(logging.customerId)} onClose={() => setLogging(null)} />}
    </div>
  )
}

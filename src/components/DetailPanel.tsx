import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { playbook, whatHappened, whyItMatters } from '../lib/copy'
import { portfolioAverages } from '../lib/analytics'
import { timeAgo } from '../lib/format'
import { DENIED_REASON } from '../lib/permissions'
import { useStore } from '../lib/store'
import type { Task } from '../lib/today'
import type { Dimension } from '../lib/types'
import { SIMULATED_NOTE, ThreadView } from './Chat'
import { EscalateButton, EscalationBanner } from './Escalation'
import { LikelihoodPanel } from './Likelihood'
import { Timeline } from './LogAndHistory'
import { EmailButton, QuoteButton, QuoteCopy } from './QuoteAndEmail'
import { QuickLog } from './QuickLog'
import { ScoreBreakdown } from './ScoreBreakdown'
import { Avatar, btnPrimary, btnSecondary, Gate, LiveDot, PriorityBadge, ScoreBar, StatusChip, TypeBadge } from './ui'

const DIM_LABEL: Record<Dimension, string> = { urgency: 'Urgency', intent: 'Intent', impact: 'Commercial impact' }

function Block({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 id={id} className="text-xs font-semibold uppercase tracking-wide text-slate-600">{title}</h3>
      <div className="mt-2">{children}</div>
    </section>
  )
}

type Tab = 'likelihood' | 'scores' | 'chat' | 'history'

/**
 * The customer window: a large centred dialog. Name and the main actions stay in a header that does not
 * scroll. Left: what happened, why, what to do. Right: tabs for likelihood, scores, team chat and history.
 */
export function DetailPanel({ customerId, task, onClose, onSuggestIdea }: { customerId: string; task?: Task; onClose: () => void; onSuggestIdea: (customerId: string) => void }) {
  const { rows, weights, can, staff, reassign, getStaff, now, markThreadRead } = useStore()
  const row = rows.find((r) => r.analysis.customer.id === customerId)
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const rightRef = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState<Tab>('likelihood')
  const scrolls = useRef<Record<string, number>>({})
  const [logging, setLogging] = useState<'log' | 'done' | null>(null)

  // Focus management: move focus in, trap Tab, close on Escape, restore on unmount.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      // A dialog on top (email, log, escalate) handles its own Escape.
      if (document.querySelector('[data-modal="true"]')) return
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab' && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')
        const list = Array.from(f).filter((el) => el.offsetParent !== null)
        if (!list.length) return
        const first = list[0]
        const last = list[list.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      opener?.focus?.()
    }
  }, [onClose])

  // Each tab remembers how far it was scrolled.
  const switchTab = (next: Tab) => {
    if (rightRef.current) scrolls.current[tab] = rightRef.current.scrollTop
    setTab(next)
  }
  useLayoutEffect(() => {
    if (rightRef.current) rightRef.current.scrollTop = scrolls.current[tab] ?? 0
  }, [tab])

  if (!row) return null
  const a = row.analysis
  const c = a.customer
  const pb = playbook(a)
  const total = (d: Dimension) => a.hits.filter((h) => h.dimension === d).reduce((s, h) => s + h.points, 0)
  const averages = portfolioAverages(rows.map((r) => r.analysis))
  const wTotal = weights.urgency + weights.intent + weights.impact
  const canMarkDone = !!task && task.doneMode !== 'none'
  const tabs: { id: Tab; label: string }[] = [
    { id: 'likelihood', label: 'Likelihood' },
    { id: 'scores', label: 'Scores' },
    { id: 'chat', label: 'Team chat' },
    { id: 'history', label: `History (${row.history.length})` },
  ]

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 md:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="panel-title"
        className="modal-in flex h-full w-full flex-col overflow-hidden border border-slate-200 bg-white shadow-2xl md:h-[90vh] md:w-[90vw] md:max-w-[1100px] md:rounded-2xl"
      >
        {/* Header: always visible, with the main actions */}
        <header className="flex-none border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <PriorityBadge priority={a.priority} score={a.scores.overall} />
                <TypeBadge type={a.opportunityType} />
                <StatusChip status={row.status} />
                <LiveDot />
              </div>
              <h2 id="panel-title" className="mt-1 text-2xl font-bold text-slate-900">{c.name}</h2>
              <p className="text-sm text-slate-700">
                {c.product} {c.version} · {c.licenses} licenses · Maintenance {c.maintenance.toLowerCase()}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
                <span className="flex items-center gap-2"><Avatar staff={row.rep} /> Assigned to <span className="font-semibold">{row.rep.name}</span></span>
                <Gate allowed={can.reassign} reason={DENIED_REASON.reassign}>
                  <label className="flex items-center gap-2">
                    Reassign to
                    <select value={row.rep.id} onChange={(e) => reassign(c.id, e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800">
                      {staff.filter((s) => s.role !== 'Read-only (Exec)').map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </label>
                </Gate>
                <span className="text-xs text-slate-600">{row.lastTouch ? `Last touched by ${getStaff(row.lastTouch.staffId).name}, ${timeAgo(row.lastTouch.at, now)}` : 'Not touched yet'}</span>
              </div>
            </div>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close customer window" className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">✕ Close</button>
          </div>
          <div role="group" aria-label="Actions" className="mt-3 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
            <EmailButton row={row} />
            <QuoteButton row={row} compact />
            <Gate allowed={can.log} reason={DENIED_REASON.log}>
              <button type="button" className={btnSecondary} onClick={() => setLogging('log')}>✎ Log action</button>
            </Gate>
            <EscalateButton row={row} />
          </div>
        </header>

        {/* From a task: what you came here to do */}
        {task && (
          <div role="region" aria-label="Task" className="flex flex-none flex-wrap items-center justify-between gap-3 border-b border-indigo-200 bg-indigo-50 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-800">Your task</p>
              <p className="text-base font-bold text-slate-900">{task.action}</p>
              <p className="text-sm text-slate-800">{task.reason}</p>
            </div>
            {canMarkDone && (
              <Gate allowed={can.log || task.doneMode === 'read'} reason={DENIED_REASON.log}>
                <button type="button" className={btnPrimary} onClick={() => (task.doneMode === 'read' && task.threadId ? (markThreadRead(task.threadId), onClose()) : setLogging('done'))}>✓ Mark done</button>
              </Gate>
            )}
          </div>
        )}
        <EscalationBanner row={row} />

        {/* Body: two columns on desktop, each scrolls on its own */}
        <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-2 lg:overflow-hidden">
          <div className="space-y-4 p-4 sm:p-5 lg:overflow-y-auto" data-col="left">
            <Block id="what" title="What happened"><p className="text-base leading-relaxed text-slate-900">{whatHappened(a)}</p></Block>
            <Block id="matters" title="Why it matters"><p className="text-base leading-relaxed text-slate-900">{whyItMatters(a)}</p></Block>
            <Block id="why-now" title="Why now">
              <p className="mb-2 text-xs text-slate-600">Every rule that fired, with the points it added. Points add up to each score (capped at 100).</p>
              {(['urgency', 'intent', 'impact'] as Dimension[]).map((d) => {
                const hits = a.hits.filter((h) => h.dimension === d)
                return (
                  <div key={d} className="mb-3 last:mb-0">
                    <div className="flex justify-between text-sm font-semibold text-slate-900">
                      <span>{DIM_LABEL[d]}</span>
                      <span className="tabular-nums">{a.scores[d]}{total(d) > 100 ? ` (${total(d)} capped)` : ''}</span>
                    </div>
                    {hits.length === 0 ? <p className="text-sm text-slate-600">No rules fired.</p> : (
                      <ul className="mt-1 space-y-1">
                        {hits.map((h) => (
                          <li key={h.id} className="flex gap-2 text-sm">
                            <span aria-hidden className="mt-0.5 text-emerald-600">✓</span>
                            <span className="w-10 shrink-0 font-semibold tabular-nums text-indigo-700">+{h.points}</span>
                            <span className="text-slate-900"><span className="font-medium">{h.label}.</span> <span className="text-slate-600">{h.detail}</span></span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )
              })}
            </Block>
            <Block id="suggested" title="Suggested action">
              <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-800">Recommended</p>
                <p className="font-semibold text-slate-900">{pb.primary.title}</p>
                <p className="text-sm text-slate-800">{pb.primary.detail}</p>
              </div>
              <div className="mt-2 rounded-lg border border-slate-200 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Backup</p>
                <p className="font-semibold text-slate-900">{pb.backup.title}</p>
                <p className="text-sm text-slate-800">{pb.backup.detail}</p>
              </div>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-600">Talk track</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-900">{pb.talkTrack.map((t) => <li key={t}>{t}</li>)}</ul>
              <div className="mt-3"><QuoteCopy row={row} /></div>
              <button type="button" onClick={() => onSuggestIdea(c.id)} className="mt-3 block text-sm font-medium text-indigo-700 hover:underline">💡 Suggest an idea about this customer</button>
            </Block>
          </div>

          <div ref={rightRef} className="border-t border-slate-200 p-4 sm:p-5 lg:overflow-y-auto lg:border-l lg:border-t-0" data-col="right">
            <div role="tablist" aria-label="Customer details" className="mb-3 flex flex-wrap gap-1 border-b border-slate-200">
              {tabs.map((t) => (
                <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls="tab-body" onClick={() => switchTab(t.id)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold ${tab === t.id ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{t.label}</button>
              ))}
            </div>
            <div role="tabpanel" id="tab-body" aria-labelledby={`tab-${tab}`}>
              {tab === 'likelihood' && <LikelihoodPanel likelihood={row.likelihood} />}
              {tab === 'scores' && (
                <div>
                  <div className="space-y-3">
                    <ScoreBar label="Urgency" value={a.scores.urgency} />
                    <ScoreBar label="Intent" value={a.scores.intent} />
                    <ScoreBar label="Commercial impact" value={a.scores.impact} />
                  </div>
                  <p className="mt-3 text-sm text-slate-900">
                    <span className="font-semibold">Overall {a.scores.overall} → {a.priority} priority.</span>{' '}
                    <span className="text-slate-600">
                      Blend: {Math.round((weights.urgency / wTotal) * 100)}% urgency, {Math.round((weights.intent / wTotal) * 100)}% intent, {Math.round((weights.impact / wTotal) * 100)}% impact. High is 55+, Medium is 35+.
                    </span>
                  </p>
                  <h4 className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-600">Score breakdown vs portfolio average</h4>
                  <div className="mt-2"><ScoreBreakdown analysis={a} averages={averages} /></div>
                </div>
              )}
              {tab === 'chat' && (
                <div>
                  <p className="mb-2 text-xs text-amber-800">{SIMULATED_NOTE}</p>
                  <ThreadView threadId={c.id} height="h-80" />
                </div>
              )}
              {tab === 'history' && <Timeline row={row} />}
            </div>
          </div>
        </div>
      </div>
      {logging && <QuickLog mode={logging} customerId={c.id} customerName={c.name} onClose={() => setLogging(null)} />}
    </div>
  )
}

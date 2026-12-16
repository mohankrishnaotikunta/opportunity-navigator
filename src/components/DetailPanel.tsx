import { useEffect, useRef, type ReactNode } from 'react'
import { timeAgo } from '../lib/format'
import { playbook, whatHappened, whyItMatters } from '../lib/copy'
import { useStore } from '../lib/store'
import type { Dimension } from '../lib/types'
import { EmailButton, QuoteButton } from './QuoteAndEmail'
import { ThreadView, SIMULATED_NOTE } from './Chat'
import { EscalateButton, EscalationBanner } from './Escalation'
import { ScoreBreakdown } from './ScoreBreakdown'
import { LikelihoodPanel } from './Likelihood'
import { portfolioAverages } from '../lib/analytics'
import { LogForm, Timeline } from './LogAndHistory'
import { DENIED_REASON } from '../lib/permissions'
import { Avatar, Gate, LiveDot, PriorityBadge, ScoreBar, StatusChip, TypeBadge } from './ui'

const DIM_LABEL: Record<Dimension, string> = { urgency: 'Urgency', intent: 'Intent', impact: 'Commercial impact' }

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`sec-${n}`} className="border-t border-slate-100 px-5 py-4">
      <h3 id={`sec-${n}`} className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      <div className="mt-2">{children}</div>
    </section>
  )
}

export function DetailPanel({ customerId, onClose, onSuggestIdea }: { customerId: string; onClose: () => void; onSuggestIdea: (customerId: string) => void }) {
  const { rows, weights, can, staff, reassign, getStaff, now } = useStore()
  const row = rows.find((r) => r.analysis.customer.id === customerId)
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  // Focus management: move focus in, trap Tab, close on Escape, restore on unmount.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      // A modal on top (email) handles its own Escape.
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

  if (!row) return null
  const a = row.analysis
  const c = a.customer
  const pb = playbook(a)
  const total = (d: Dimension) => a.hits.filter((h) => h.dimension === d).reduce((s, h) => s + h.points, 0)
  const averages = portfolioAverages(rows.map((r) => r.analysis))
  const wTotal = weights.urgency + weights.intent + weights.impact

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="panel-title"
        className="slide-in relative flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl"
      >
        {/* 1. Header */}
        <header className="border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <PriorityBadge priority={a.priority} score={a.scores.overall} />
                <TypeBadge type={a.opportunityType} />
                <StatusChip status={row.status} />
              </div>
              <h2 id="panel-title" className="mt-2 text-xl font-bold text-slate-900">{c.name}</h2>
              <p className="text-sm text-slate-600">
                {c.product} {c.version} · {c.licenses} licenses · Maintenance {c.maintenance.toLowerCase()}
              </p>
              <p className="mt-2 flex items-center gap-2 text-sm text-slate-700">
                <Avatar staff={row.rep} /> Assigned to <span className="font-semibold">{row.rep.name}</span>
                <LiveDot />
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <Gate allowed={can.reassign} reason={DENIED_REASON.reassign}>
                  <label className="flex items-center gap-2">
                    Reassign to
                    <select
                      value={row.rep.id}
                      onChange={(e) => reassign(c.id, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800"
                    >
                      {staff.filter((s) => s.role !== 'Read-only (Exec)').map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </label>
                </Gate>
                <span className="text-xs text-slate-500">
                  {row.lastTouch ? `Last touched by ${getStaff(row.lastTouch.staffId).name}, ${timeAgo(row.lastTouch.at, now)}` : 'Not touched yet'}
                </span>
              </div>
            </div>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close details" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">✕</button>
          </div>
        </header>

        <EscalationBanner row={row} />

        {/* 2. What happened */}
        <Section n={2} title="What happened"><p className="text-sm leading-relaxed text-slate-800">{whatHappened(a)}</p></Section>

        {/* 3. Why it matters */}
        <Section n={3} title="Why it matters"><p className="text-sm leading-relaxed text-slate-800">{whyItMatters(a)}</p></Section>

        {/* 4. Why this customer, why now */}
        <Section n={4} title="Why this customer, why now">
          <p className="mb-2 text-xs text-slate-500">Every rule that fired, with the points it added. Points add up to each score (capped at 100).</p>
          {(['urgency', 'intent', 'impact'] as Dimension[]).map((d) => {
            const hits = a.hits.filter((h) => h.dimension === d)
            return (
              <div key={d} className="mb-3">
                <div className="flex justify-between text-sm font-semibold text-slate-800">
                  <span>{DIM_LABEL[d]}</span>
                  <span className="tabular-nums">{a.scores[d]}{total(d) > 100 ? ` (${total(d)} capped)` : ''}</span>
                </div>
                {hits.length === 0 ? (
                  <p className="text-sm text-slate-500">No rules fired.</p>
                ) : (
                  <ul className="mt-1 space-y-1">
                    {hits.map((h) => (
                      <li key={h.id} className="flex gap-2 text-sm">
                        <span aria-hidden className="mt-0.5 text-emerald-600">✓</span>
                        <span className="w-10 shrink-0 font-semibold tabular-nums text-indigo-700">+{h.points}</span>
                        <span className="text-slate-800"><span className="font-medium">{h.label}.</span> <span className="text-slate-500">{h.detail}</span></span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </Section>

        {/* 5. Suggested action */}
        <Section n={5} title="Suggested action">
          <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Recommended</p>
            <p className="font-semibold text-slate-900">{pb.primary.title}</p>
            <p className="text-sm text-slate-700">{pb.primary.detail}</p>
          </div>
          <div className="mt-2 rounded-lg border border-slate-200 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Backup</p>
            <p className="font-semibold text-slate-900">{pb.backup.title}</p>
            <p className="text-sm text-slate-700">{pb.backup.detail}</p>
          </div>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Talk track</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-800">
            {pb.talkTrack.map((t) => <li key={t}>{t}</li>)}
          </ul>
        </Section>

        {/* 6. Opportunity prioritization */}
        <Section n={6} title="Opportunity prioritization">
          <div className="space-y-3">
            <ScoreBar label="Urgency" value={a.scores.urgency} />
            <ScoreBar label="Intent" value={a.scores.intent} />
            <ScoreBar label="Commercial impact" value={a.scores.impact} />
          </div>
          <p className="mt-3 text-sm text-slate-800">
            <span className="font-semibold">Overall {a.scores.overall} → {a.priority} priority.</span>{' '}
            <span className="text-slate-500">
              Blend: {Math.round((weights.urgency / wTotal) * 100)}% urgency, {Math.round((weights.intent / wTotal) * 100)}% intent, {Math.round((weights.impact / wTotal) * 100)}% impact. High is 55+, Medium is 35+.
            </span>
          </p>
          <h4 className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Score breakdown vs portfolio average</h4>
          <div className="mt-2"><ScoreBreakdown analysis={a} averages={averages} /></div>
        </Section>

        {/* Likelihood to act */}
        <Section n={11} title="Likelihood to act"><LikelihoodPanel likelihood={row.likelihood} /></Section>

        {/* 7. Action buttons */}
        <Section n={7} title="Take action">
          <div className="space-y-3">
            <EmailButton row={row} />
            <QuoteButton row={row} />
            <EscalateButton row={row} />
            <button type="button" onClick={() => onSuggestIdea(c.id)} className="block text-sm font-medium text-indigo-700 hover:underline">💡 Suggest an idea about this customer</button>
          </div>
        </Section>

        {/* 8. Log your action */}
        <Section n={8} title="Log your action"><LogForm row={row} /></Section>

        {/* 9. History timeline */}
        <Section n={9} title={`History (${row.history.length})`}><Timeline row={row} /></Section>

        {/* 10. Team thread */}
        <Section n={10} title="Team thread">
          <p className="mb-2 text-xs text-amber-800">{SIMULATED_NOTE}</p>
          <ThreadView threadId={c.id} height="h-64" />
        </Section>
      </div>
    </div>
  )
}

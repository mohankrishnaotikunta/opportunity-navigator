import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ageDays, isActive, isUnanswered, type EscalationAction } from '../lib/escalation'
import { formatDateTime, timeAgo } from '../lib/format'
import { DENIED_REASON } from '../lib/permissions'
import { useStore, type Row } from '../lib/store'
import { ESCALATION_REASONS, type Escalation, type EscalationReason, type EscalationUrgency } from '../lib/types'
import { Avatar, btnPrimary, btnSecondary, Gate, inputCls } from './ui'

const urgencyCls = (u: EscalationUrgency) => (u === 'Urgent' ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-slate-100 text-slate-600 ring-slate-200')
export const UrgencyBadge = ({ urgency }: { urgency: EscalationUrgency }) => (
  <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${urgencyCls(urgency)}`}>{urgency}</span>
)

export function EscalateModal({ row, onClose }: { row: Row; onClose: () => void }) {
  const { escalate, lead, user } = useStore()
  const [reason, setReason] = useState<EscalationReason>(ESCALATION_REASONS[0])
  const [urgency, setUrgency] = useState<EscalationUrgency>('Normal')
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const firstRef = useRef<HTMLSelectElement>(null)
  const c = row.analysis.customer

  useEffect(() => {
    firstRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'Tab' && ref.current) {
        const list = Array.from(ref.current.querySelectorAll<HTMLElement>('button:not([disabled]),input,select,textarea'))
        const first = list[0], last = list[list.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!note.trim()) return
    if (escalate(c.id, reason, urgency, note)) onClose()
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} aria-hidden />
      <div ref={ref} data-modal="true" role="dialog" aria-modal="true" aria-labelledby="esc-title" className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <h2 id="esc-title" className="text-lg font-bold text-slate-900">Escalate {c.name} to {lead.name}</h2>
        <p className="text-sm text-slate-500">
          The account moves to the team lead and you stay visible as "raised by {user.name}". The lead can accept, send it back with guidance, or resolve it.
        </p>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block text-sm font-medium text-slate-700">Reason
            <select ref={firstRef} className={`${inputCls} mt-1`} value={reason} onChange={(e) => setReason(e.target.value as EscalationReason)}>
              {ESCALATION_REASONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Urgency</legend>
            <div className="mt-1 flex gap-4">
              {(['Normal', 'Urgent'] as const).map((u) => (
                <label key={u} className="flex items-center gap-2 text-sm text-slate-800">
                  <input type="radio" name="urgency" checked={urgency === u} onChange={() => setUrgency(u)} className="accent-indigo-600" /> {u}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-medium text-slate-700">Note <span className="font-normal text-red-700">(required)</span>
            <textarea
              className={`${inputCls} mt-1`}
              rows={4}
              maxLength={600}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={touched && !note.trim()}
              aria-describedby="esc-note-err"
              placeholder="What do you need from the lead? What have you tried?"
            />
            <span id="esc-note-err" role="alert" className="text-xs text-red-700">{touched && !note.trim() ? 'Add a note so the lead has context.' : ''}</span>
          </label>
          <div className="flex gap-2">
            <button type="submit" className={btnPrimary}>Escalate to lead</button>
            <button type="button" className={btnSecondary} onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}

export function EscalateButton({ row }: { row: Row }) {
  const { can } = useStore()
  const [open, setOpen] = useState(false)
  const already = !!row.escalation
  const allowed = can.escalate && !already
  const reason = !can.escalate ? DENIED_REASON.escalate : 'This customer is already escalated.'
  return (
    <>
      <Gate allowed={allowed} reason={reason}>
        <button type="button" className={btnSecondary} onClick={() => setOpen(true)}>⚑ Escalate to lead</button>
      </Gate>
      {open && <EscalateModal row={row} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Accept / Send back / Resolve, for the team lead. Send back and resolve need a note. */
export function EscalationResponder({ escalation }: { escalation: Escalation }) {
  const { respondToEscalation, can } = useStore()
  const [mode, setMode] = useState<EscalationAction | null>(null)
  const [note, setNote] = useState('')
  if (!isActive(escalation)) return null

  const go = (a: EscalationAction) => {
    if (respondToEscalation(escalation.id, a, note)) {
      setMode(null)
      setNote('')
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {escalation.status === 'Pending' && (
          <Gate allowed={can.manageEscalations} reason={DENIED_REASON.manageEscalations}>
            <button type="button" className={btnPrimary} onClick={() => go('accept')}>Accept</button>
          </Gate>
        )}
        <Gate allowed={can.manageEscalations} reason={DENIED_REASON.manageEscalations}>
          <button type="button" className={btnSecondary} aria-pressed={mode === 'sendBack'} onClick={() => setMode(mode === 'sendBack' ? null : 'sendBack')}>Send back with guidance</button>
        </Gate>
        <Gate allowed={can.manageEscalations} reason={DENIED_REASON.manageEscalations}>
          <button type="button" className={btnSecondary} aria-pressed={mode === 'resolve'} onClick={() => setMode(mode === 'resolve' ? null : 'resolve')}>Resolve</button>
        </Gate>
      </div>
      {mode && (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <label className="block text-sm font-medium text-slate-700">
            {mode === 'sendBack' ? 'Guidance for the rep' : 'How was it resolved?'} <span className="font-normal text-red-700">(required)</span>
            <textarea className={`${inputCls} mt-1`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
          </label>
          <div className="mt-2 flex gap-2">
            <button type="button" className={btnPrimary} disabled={!note.trim()} onClick={() => go(mode)}>
              {mode === 'sendBack' ? 'Send back' : 'Mark resolved'}
            </button>
            <button type="button" className={btnSecondary} onClick={() => { setMode(null); setNote('') }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Shown in the customer panel while an escalation is open. */
export function EscalationBanner({ row }: { row: Row }) {
  const { now, getStaff } = useStore()
  const e = row.escalation
  if (!e) return null
  const late = isUnanswered(e, now)
  return (
    <section aria-label="Open escalation" className="border-t border-violet-200 bg-violet-50 px-5 py-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-violet-800">Escalated · {e.status}</h3>
      <p className="mt-1 text-sm text-slate-800">
        With <span className="font-semibold">{getStaff(e.leadId).name}</span>, raised by <span className="font-semibold">{getStaff(e.raisedBy).name}</span> {timeAgo(e.at, now)}.
      </p>
      <p className="mt-1 text-sm text-slate-700">
        <span className="font-medium">{e.reason}</span> <UrgencyBadge urgency={e.urgency} /> {e.note}
      </p>
      {late && <p className="mt-1 text-xs font-medium text-red-700">No response for more than 2 days, so this account counts as Delayed.</p>}
      <div className="mt-3"><EscalationResponder escalation={e} /></div>
    </section>
  )
}

export function EscalationsPage({ onOpen }: { onOpen: (id: string) => void }) {
  const { escalations, rows, getStaff, now, can } = useStore()
  const active = escalations.filter(isActive).sort((a, b) => (a.urgency === b.urgency ? a.at.localeCompare(b.at) : a.urgency === 'Urgent' ? -1 : 1))
  const handled = escalations.filter((e) => !isActive(e))
  const rowOf = (id: string) => rows.find((r) => r.analysis.customer.id === id)!

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Escalations</h1>
        <p className="text-sm text-slate-600">
          Accounts escalated to the team lead, urgent first, oldest first. Pending escalations with no response after 2 days count as Delayed.
          {!can.manageEscalations && ' You can view the queue, but only the team lead can respond.'}
        </p>
      </div>
      {active.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">No open escalations. Reps can escalate from any customer.</p>
      ) : (
        <ul className="space-y-3">
          {active.map((e) => {
            const r = rowOf(e.customerId)
            const a = r.analysis
            const late = isUnanswered(e, now)
            return (
              <li key={e.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <button type="button" onClick={() => onOpen(a.customer.id)} className="text-lg font-semibold text-slate-900 hover:text-indigo-700 hover:underline">{a.customer.name}</button>
                    <p className="text-sm text-slate-600">{e.reason} · <UrgencyBadge urgency={e.urgency} /> · {e.status}</p>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <p title={formatDateTime(e.at)}>Raised {timeAgo(e.at, now)} ({ageDays(e, now).toFixed(1)} days)</p>
                    {late && <p className="font-semibold text-red-700">No response: counts as Delayed</p>}
                  </div>
                </div>
                <p className="mt-2 flex items-center gap-2 text-sm text-slate-700"><Avatar staff={getStaff(e.raisedBy)} /> Raised by <span className="font-semibold">{getStaff(e.raisedBy).name}</span></p>
                <p className="mt-1 rounded-md bg-slate-50 p-2 text-sm text-slate-800">{e.note}</p>
                <p className="mt-2 text-sm text-slate-600">
                  Scores: urgency <b>{a.scores.urgency}</b> · intent <b>{a.scores.intent}</b> · impact <b>{a.scores.impact}</b> · overall <b>{a.scores.overall}</b> · {a.customer.licenses} licenses at stake
                </p>
                <div className="mt-3"><EscalationResponder escalation={e} /></div>
              </li>
            )
          })}
        </ul>
      )}
      {handled.length > 0 && (
        <section aria-labelledby="handled-h">
          <h2 id="handled-h" className="mb-2 text-sm font-semibold text-slate-900">Handled</h2>
          <ul className="space-y-2">
            {handled.map((e) => (
              <li key={e.id} className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
                <button type="button" onClick={() => onOpen(e.customerId)} className="font-medium text-indigo-700 hover:underline">{rowOf(e.customerId).analysis.customer.name}</button>{' '}
                <span className="text-slate-600">· {e.status} by {e.respondedBy ? getStaff(e.respondedBy).name : '—'} · {e.responseNote}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

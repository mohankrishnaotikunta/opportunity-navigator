import { useState } from 'react'
import { briefFor, type Bullet } from '../lib/brief'
import { whatHappened, whyItMatters } from '../lib/copy'
import { DENIED_REASON } from '../lib/permissions'
import { useStore, type Row } from '../lib/store'
import type { Analysis, Dimension } from '../lib/types'
import { btnSecondary, Gate, inputCls } from './ui'

const DIM_LABEL: Record<Dimension, string> = { urgency: 'Urgency', intent: 'Intent', impact: 'Commercial impact' }

function Group({ title, bullets }: { title: string; bullets: Bullet[] }) {
  return (
    <div>
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">{title}</h3>
      <ul className="mt-1 space-y-0.5 text-[13px] leading-snug text-slate-900">
        {bullets.map((b) => (
          <li key={b.lead} className="flex gap-1.5"><span aria-hidden className="text-slate-400">•</span><span><strong>{b.lead}:</strong> {b.text}</span></li>
        ))}
      </ul>
    </div>
  )
}

function MoreDetail({ a }: { a: Analysis }) {
  const total = (d: Dimension) => a.hits.filter((h) => h.dimension === d).reduce((s, h) => s + h.points, 0)
  return (
    <div className="mt-2 space-y-3 border-t border-slate-100 pt-2 text-sm text-slate-900">
      <p><span className="font-semibold">What happened. </span>{whatHappened(a)}</p>
      <p><span className="font-semibold">Why it matters. </span>{whyItMatters(a)}</p>
      <div>
        <p className="font-semibold">Why now: every rule that fired</p>
        <p className="text-xs text-slate-600">Points add up to each score (capped at 100).</p>
        {(['urgency', 'intent', 'impact'] as Dimension[]).map((d) => (
          <div key={d} className="mt-2">
            <div className="flex justify-between text-sm font-semibold"><span>{DIM_LABEL[d]}</span><span className="tabular-nums">{a.scores[d]}{total(d) > 100 ? ` (${total(d)} capped)` : ''}</span></div>
            {a.hits.filter((h) => h.dimension === d).length === 0 ? <p className="text-xs text-slate-600">No rules fired.</p> : (
              <ul className="space-y-0.5">
                {a.hits.filter((h) => h.dimension === d).map((h) => (
                  <li key={h.id} className="flex gap-2 text-xs"><span className="w-8 shrink-0 font-semibold tabular-nums text-indigo-700">+{h.points}</span><span><span className="font-medium">{h.label}.</span> <span className="text-slate-600">{h.detail}</span></span></li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** One compact card (three short bullet groups, optional detail) and a quick note field that saves to history. */
export function BriefCard({ row }: { row: Row }) {
  const { logAction, can } = useStore()
  const a = row.analysis
  const brief = briefFor(a)
  const [more, setMore] = useState(false)
  const [note, setNote] = useState('')
  const [saved, setSaved] = useState(false)

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (note.trim() && logAction(a.customer.id, 'Note added', note)) { setNote(''); setSaved(true) }
  }

  return (
    <div>
      <section aria-label="Summary" className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
        <div className="grid gap-x-5 gap-y-2 md:grid-cols-3">
          <Group title="What happened" bullets={brief.happened} />
          <Group title="Why it matters" bullets={brief.matters} />
          <Group title="Why now" bullets={brief.whyNow} />
        </div>
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="mt-2 text-xs font-semibold text-indigo-700 hover:underline">{more ? '− Less detail' : '+ More detail'}</button>
        {more && <MoreDetail a={a} />}
      </section>
      <form onSubmit={save} className="mt-2 flex items-center gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Quick note about {a.customer.name}</span>
          <Gate allowed={can.log} reason={DENIED_REASON.log}>
            <input className={`${inputCls} !py-1.5`} maxLength={300} value={note} onChange={(e) => { setNote(e.target.value); setSaved(false) }} placeholder="Notes: jot something for the history…" />
          </Gate>
        </label>
        <Gate allowed={can.log} reason={DENIED_REASON.log}>
          <button type="submit" className={`${btnSecondary} !py-1.5`} disabled={!note.trim()}>Save note</button>
        </Gate>
        <span role="status" className="text-xs text-emerald-700">{saved ? 'Saved to history' : ''}</span>
      </form>
    </div>
  )
}

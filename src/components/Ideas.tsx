import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { filterIdeas, ideaStats, ideaTitle, REASON_REQUIRED, sortIdeas, validateDraft, type IdeaFilters, type IdeaSort, type IdeaView } from '../lib/ideas'
import { formatDateTime, timeAgo } from '../lib/format'
import { DENIED_REASON } from '../lib/permissions'
import { SEED_CUSTOMERS } from '../lib/seed'
import { useStore } from '../lib/store'
import { IDEA_CATEGORIES, IDEA_STATUSES, type IdeaCategory, type IdeaImpact, type IdeaStatus } from '../lib/types'
import { btnPrimary, btnSecondary, Gate, inputCls } from './ui'

const customerName = (id?: string) => SEED_CUSTOMERS.find((c) => c.id === id)?.name
const STATUS_STYLE: Record<IdeaStatus, string> = {
  New: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  'Under review': 'bg-sky-50 text-sky-800 ring-sky-200',
  Planned: 'bg-violet-50 text-violet-700 ring-violet-200',
  Done: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  Declined: 'bg-zinc-100 text-zinc-600 ring-zinc-300',
}
const IMPACT_STYLE: Record<IdeaImpact, string> = {
  High: 'bg-slate-800 text-white ring-slate-800',
  Medium: 'bg-slate-200 text-slate-800 ring-slate-300',
  Low: 'bg-white text-slate-600 ring-slate-300',
}
const chip = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset'

export const LightbulbIcon = ({ size = 20 }: { size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 18h6M10 22h4" /><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z" />
  </svg>
)

/** Short form: about 30 seconds. Opens from the header or from a customer (prefilled). */
export function IdeaForm({ customerId, onClose }: { customerId?: string; onClose: () => void }) {
  const { submitIdea, can } = useStore()
  const [problem, setProblem] = useState('')
  const [solution, setSolution] = useState('')
  const [category, setCategory] = useState<IdeaCategory>('Process')
  const [impact, setImpact] = useState<IdeaImpact>('Medium')
  const [related, setRelated] = useState(customerId ?? '')
  const [anonymous, setAnonymous] = useState(false)
  const [touched, setTouched] = useState(false)
  const [done, setDone] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const firstRef = useRef<HTMLTextAreaElement>(null)
  const errors = validateDraft({ problem, solution })

  useEffect(() => {
    firstRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'Tab' && ref.current) {
        const list = Array.from(ref.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea'))
        const first = list[0], last = list[list.length - 1]
        if (!first) return
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [onClose, done])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (Object.keys(errors).length) return
    if (submitIdea({ problem, solution, category, impact, customerId: related || undefined, anonymous })) setDone(true)
  }
  const another = () => {
    setProblem(''); setSolution(''); setTouched(false); setDone(false); setAnonymous(false)
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} aria-hidden />
      <div ref={ref} data-modal="true" role="dialog" aria-modal="true" aria-labelledby="idea-title" className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="idea-title" className="flex items-center gap-2 text-lg font-bold text-slate-900"><span className="text-amber-500"><LightbulbIcon /></span> Drop an idea</h2>
            <p className="text-sm text-slate-500">Two boxes and you are done. No need to wait for a meeting.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">✕</button>
        </div>

        {done ? (
          <div className="mt-6 text-center" role="status">
            <p className="text-lg font-semibold text-slate-900">Thanks, your idea is on the board.</p>
            <p className="mt-1 text-sm text-slate-600">The team has been told in the Team channel{anonymous ? ' (without your name)' : ''}.</p>
            <div className="mt-4 flex justify-center gap-2">
              <a href="#/ideas" onClick={onClose} className={btnPrimary}>View the Ideas board</a>
              <button type="button" className={btnSecondary} onClick={another}>Drop another</button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
            {!can.ideas && <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">{DENIED_REASON.ideas}</p>}
            <label className="block text-sm font-medium text-slate-700">What's the problem? <span className="font-normal text-red-700">(required)</span>
              <textarea ref={firstRef} className={`${inputCls} mt-1`} rows={3} maxLength={500} value={problem} onChange={(e) => setProblem(e.target.value)} aria-invalid={touched && !!errors.problem} aria-describedby="idea-problem-err" />
              <span id="idea-problem-err" role="alert" className="text-xs text-red-700">{touched ? errors.problem : ''}</span>
            </label>
            <label className="block text-sm font-medium text-slate-700">What's your idea for a solution? <span className="font-normal text-red-700">(required)</span>
              <textarea className={`${inputCls} mt-1`} rows={3} maxLength={500} value={solution} onChange={(e) => setSolution(e.target.value)} aria-invalid={touched && !!errors.solution} aria-describedby="idea-solution-err" />
              <span id="idea-solution-err" role="alert" className="text-xs text-red-700">{touched ? errors.solution : ''}</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">Category
                <select className={`${inputCls} mt-1`} value={category} onChange={(e) => setCategory(e.target.value as IdeaCategory)}>
                  {IDEA_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium text-slate-700">Expected impact
                <select className={`${inputCls} mt-1`} value={impact} onChange={(e) => setImpact(e.target.value as IdeaImpact)}>
                  {(['Low', 'Medium', 'High'] as const).map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
            </div>
            <label className="block text-sm font-medium text-slate-700">Related customer <span className="font-normal text-slate-400">(optional)</span>
              <select className={`${inputCls} mt-1`} value={related} onChange={(e) => setRelated(e.target.value)}>
                <option value="">None</option>
                {SEED_CUSTOMERS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="flex items-start gap-2 text-sm text-slate-800">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-indigo-600" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
              <span>Post anonymously to the lead
                <span className="block text-xs text-slate-500">Everyone, including the lead, sees only "Anonymous". Your name is not shown in the feed, the board or the log.</span>
              </span>
            </label>
            <div className="flex gap-2 pt-1">
              <Gate allowed={can.ideas} reason={DENIED_REASON.ideas}><button type="submit" className={btnPrimary}>Post idea</button></Gate>
              <button type="button" className={btnSecondary} onClick={onClose}>Cancel</button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  )
}

function StatusControl({ idea }: { idea: IdeaView }) {
  const { setIdeaStatus, can } = useStore()
  const [status, setStatus] = useState<IdeaStatus>(idea.status)
  const [reason, setReason] = useState('')
  useEffect(() => setStatus(idea.status), [idea.status])
  const needsReason = REASON_REQUIRED.includes(status)
  const valid = status !== idea.status && (!needsReason || !!reason.trim())
  const apply = () => {
    if (setIdeaStatus(idea.id, status, reason)) setReason('')
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Gate allowed={can.manageIdeas} reason={DENIED_REASON.manageIdeas}>
        <label className="text-xs font-medium text-slate-600">Status
          <select className="mt-1 block rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800" value={status} onChange={(e) => setStatus(e.target.value as IdeaStatus)}>
            {IDEA_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      </Gate>
      {needsReason && status !== idea.status && can.manageIdeas && (
        <label className="min-w-48 flex-1 text-xs font-medium text-slate-600">Short reason <span className="text-red-700">(required)</span>
          <input className={`${inputCls} mt-1`} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      {can.manageIdeas && <button type="button" className={btnSecondary} disabled={!valid} onClick={apply}>Apply</button>}
    </div>
  )
}

function IdeaCard({ idea, onOpenCustomer }: { idea: IdeaView; onOpenCustomer: (id: string) => void }) {
  const { toggleIdeaVote, commentOnIdea, dismissIdeaNotice, can, getStaff, now } = useStore()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const customer = customerName(idea.customerId)
  const send = (e: React.FormEvent) => {
    e.preventDefault()
    if (commentOnIdea(idea.id, text)) setText('')
  }
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-label={`Idea: ${ideaTitle(idea.problem, 50)}`}>
      {idea.notice && (
        <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <span><span aria-hidden>🔔 </span><span className="font-semibold">Your idea was moved to {idea.status}</span>{idea.statusReason ? `: ${idea.statusReason}` : ''}</span>
          <button type="button" className="rounded-md border border-emerald-300 bg-white px-2 py-1 text-xs font-semibold hover:bg-emerald-100" onClick={() => dismissIdeaNotice(idea.id)}>Got it</button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${chip} ${STATUS_STYLE[idea.status]}`}>{idea.status}</span>
        <span className={`${chip} bg-slate-100 text-slate-700 ring-slate-200`}>{idea.category}</span>
        <span className={`${chip} ${IMPACT_STYLE[idea.impact]}`}>{idea.impact} impact</span>
        {idea.sample && <span className={`${chip} bg-amber-50 text-amber-800 ring-amber-200`} title="Example idea that ships with the demo">Sample data</span>}
        <button
          type="button"
          aria-pressed={idea.voted}
          aria-label={`${idea.voted ? 'Remove your upvote' : 'Upvote'}, ${idea.votes} upvote${idea.votes === 1 ? '' : 's'}`}
          onClick={() => toggleIdeaVote(idea.id)}
          disabled={!can.ideas}
          title={can.ideas ? undefined : DENIED_REASON.ideas}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold ${idea.voted ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'} disabled:cursor-not-allowed disabled:opacity-60`}
        >
          <span aria-hidden>▲</span> {idea.votes}
        </button>
      </div>
      <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Problem</h3>
      <p className="text-sm text-slate-900">{idea.problem}</p>
      <h3 className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Idea</h3>
      <p className="text-sm text-slate-900">{idea.solution}</p>
      {(idea.status === 'Done' || idea.status === 'Declined') && idea.statusReason && (
        <p className="mt-2 rounded-md bg-slate-50 p-2 text-sm text-slate-700"><span className="font-semibold">{idea.status}: </span>{idea.statusReason}</p>
      )}
      <p className="mt-3 text-xs text-slate-500">
        By <span className="font-medium text-slate-700">{idea.authorLabel}</span> ·{' '}
        <span title={formatDateTime(idea.at)}>{timeAgo(idea.at, now)}</span>
        {customer && <> · About <button type="button" className="font-medium text-indigo-700 hover:underline" onClick={() => onOpenCustomer(idea.customerId!)}>{customer}</button></>}
      </p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-sm font-medium text-indigo-700 hover:underline">
          {idea.comments.length} comment{idea.comments.length === 1 ? '' : 's'} {open ? '▲' : '▼'}
        </button>
        <StatusControl idea={idea} />
      </div>
      {open && (
        <div className="mt-3 space-y-2">
          {idea.comments.length === 0 && <p className="text-sm text-slate-500">No comments yet.</p>}
          <ul className="space-y-2">
            {idea.comments.map((c) => (
              <li key={c.id} className="rounded-lg bg-slate-50 p-2 text-sm">
                <span className="font-semibold text-slate-800">{getStaff(c.staffId).name}</span>{' '}
                <span className="text-xs text-slate-500" title={formatDateTime(c.at)}>{timeAgo(c.at, now)}</span>
                <p className="text-slate-700">{c.text}</p>
              </li>
            ))}
          </ul>
          <form onSubmit={send} className="flex gap-2">
            <Gate allowed={can.ideas} reason={DENIED_REASON.ideas}>
              <label className="flex-1"><span className="sr-only">Add a comment</span>
                <input className={inputCls} value={text} maxLength={400} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" />
              </label>
            </Gate>
            <Gate allowed={can.ideas} reason={DENIED_REASON.ideas}><button type="submit" className={btnPrimary} disabled={!text.trim()}>Comment</button></Gate>
          </form>
        </div>
      )}
    </article>
  )
}

export function IdeasPage({ onOpenCustomer, onDropIdea }: { onOpenCustomer: (id: string) => void; onDropIdea: () => void }) {
  const { ideas, can } = useStore()
  const [filters, setFilters] = useState<IdeaFilters>({ status: '', category: '', customerId: '', mineOnly: false })
  const [sort, setSort] = useState<IdeaSort>('votes')
  const visible = useMemo(() => sortIdeas(filterIdeas(ideas, filters), sort), [ideas, filters, sort])
  const sel = 'mt-1 block rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800 shadow-sm'
  const active = !!(filters.status || filters.category || filters.customerId || filters.mineOnly)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ideas</h1>
          <p className="text-sm text-slate-600">Share an idea the moment you have it. Upvote and comment on others. Only the team lead changes status.</p>
        </div>
        <Gate allowed={can.ideas} reason={DENIED_REASON.ideas}>
          <button type="button" className={btnPrimary} onClick={onDropIdea}><LightbulbIcon size={16} /> Drop an idea</button>
        </Gate>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <label className="text-xs font-medium text-slate-600">Status
          <select className={sel} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as IdeaStatus | '' })}>
            <option value="">All statuses</option>{IDEA_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select></label>
        <label className="text-xs font-medium text-slate-600">Category
          <select className={sel} value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value as IdeaCategory | '' })}>
            <option value="">All categories</option>{IDEA_CATEGORIES.map((s) => <option key={s}>{s}</option>)}
          </select></label>
        <label className="text-xs font-medium text-slate-600">Related customer
          <select className={sel} value={filters.customerId} onChange={(e) => setFilters({ ...filters, customerId: e.target.value })}>
            <option value="">Any</option>{SEED_CUSTOMERS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        <label className="text-xs font-medium text-slate-600">Sort by
          <select className={sel} value={sort} onChange={(e) => setSort(e.target.value as IdeaSort)}>
            <option value="votes">Most upvoted</option><option value="newest">Newest</option><option value="impact">Highest impact</option>
          </select></label>
        <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
          <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={filters.mineOnly} onChange={(e) => setFilters({ ...filters, mineOnly: e.target.checked })} /> My ideas
        </label>
        <p className="ml-auto pb-2 text-sm text-slate-600" aria-live="polite">{visible.length} of {ideas.length} ideas</p>
      </div>
      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="font-semibold text-slate-800">{ideas.length === 0 ? 'No ideas yet.' : 'No ideas match these filters.'}</p>
          <p className="mt-1 text-sm text-slate-500">{ideas.length === 0 ? 'Be the first to drop one.' : 'Try removing a filter.'}</p>
          {active && <button type="button" className={`${btnSecondary} mt-4`} onClick={() => setFilters({ status: '', category: '', customerId: '', mineOnly: false })}>Clear filters</button>}
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {visible.map((i) => <li key={i.id}><IdeaCard idea={i} onOpenCustomer={onOpenCustomer} /></li>)}
        </ul>
      )}
    </div>
  )
}

/** Analytics panel for managers: ideas by status, by category, and the top 3 most upvoted. */
export function IdeasPanel() {
  const { ideas } = useStore()
  const s = ideaStats(ideas)
  const axis = { fontSize: 12, fill: 'var(--color-slate-600)' }
  const bar = (data: { key: string; count: number }[], color: string, width: number) => (
    <div style={{ height: 200 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 4, right: 24 }} accessibilityLayer={false}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={axis} />
          <YAxis type="category" dataKey="key" width={width} tick={axis} />
          <Tooltip />
          <Bar dataKey="count" fill={color} radius={[0, 4, 4, 0]}><LabelList dataKey="count" position="right" fontSize={12} fill="var(--color-slate-700)" /></Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
  const open = s.byStatus.filter((x) => x.key === 'New' || x.key === 'Under review').reduce((a, b) => a + b.count, 0)
  return (
    <section aria-labelledby="ideas-h" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
      <h2 id="ideas-h" className="text-sm font-semibold text-slate-900">Ideas</h2>
      <p className="mt-1 text-sm text-slate-700"><span className="font-semibold">So what: </span>
        {ideas.length === 0 ? 'No ideas yet.' : `${open} of ${ideas.length} ideas still need a decision.`} <a className="text-indigo-700 underline" href="#/ideas">Open the Ideas board</a>
      </p>
      <div className="mt-2 grid gap-4 lg:grid-cols-3">
        <div role="img" aria-label={`Ideas by status. ${s.byStatus.map((x) => `${x.key}: ${x.count}`).join(', ')}`}>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">By status</h3>{bar(s.byStatus, '#4f46e5', 90)}
        </div>
        <div role="img" aria-label={`Ideas by category. ${s.byCategory.map((x) => `${x.key}: ${x.count}`).join(', ')}`}>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">By category</h3>{bar(s.byCategory, '#0891b2', 150)}
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Top 3 most upvoted</h3>
          {s.top.length === 0 ? <p className="mt-2 text-sm text-slate-500">No upvotes yet.</p> : (
            <ol className="mt-2 space-y-2">
              {s.top.map((i) => (
                <li key={i.id} className="rounded-lg border border-slate-200 p-2 text-sm">
                  <span className="font-semibold tabular-nums text-indigo-700">▲ {i.votes}</span> {ideaTitle(i.solution, 80)}
                  <span className="block text-xs text-slate-500">{i.status} · {i.impact} impact · {i.authorLabel}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { whyNow, playbook } from '../lib/copy'
import { timeAgo } from '../lib/format'
import { useStore, type Row } from '../lib/store'
import type { EngagementStatus, OpportunityType } from '../lib/types'
import { UploadCustomers } from './UploadCustomers'
import { DriftChip } from './Journey'
import { ActivityFeed } from './ActivityFeed'
import { BubbleMap, PipelineDonut } from './charts'
import { LikelihoodMini } from './Likelihood'
import type { LikelihoodState } from '../lib/likelihood'
import { Avatar, btnPrimary, btnSecondary, PriorityBadge, ScoreBar, StatusChip, TypeBadge } from './ui'

const OPP_TYPES: OpportunityType[] = ['Upgrade Lead', 'Renewal', 'Support-to-Sale', 'Cross-sell', 'Win-back', 'Migrate off EOL', 'Nurture']
type Sort = 'priority' | 'licenses' | 'urgency' | 'likelihood'

function SummaryStrip({ rows }: { rows: Row[] }) {
  const open = rows.filter((r) => r.status !== 'Closed / Won')
  const needAction = open.filter((r) => r.analysis.priority === 'High').length
  const unprotected = rows.filter((r) => r.analysis.maintenanceGap).reduce((s, r) => s + r.analysis.customer.licenses, 0)
  const outdated = rows.filter((r) => r.analysis.versionStatus !== 'Current').length
  const timeSensitive = open.filter((r) => r.analysis.timeSensitive).length
  const escalated = rows.filter((r) => !!r.escalation).length
  const atStake = open.filter((r) => r.analysis.priority !== 'Low').reduce((s, r) => s + r.analysis.customer.licenses, 0)
  const tiles = [
    { label: 'Customers needing action now', value: needAction, hint: 'High priority and not yet closed' },
    { label: 'Licenses with no maintenance', value: unprotected, hint: 'Licenses on customers whose maintenance is inactive' },
    { label: 'Accounts on outdated or EOL versions', value: outdated, hint: 'Behind the latest version, or on an end-of-life product' },
    { label: 'Time-sensitive triggers', value: timeSensitive, hint: 'Renewal within 30 days, open support request, or a very fresh intent signal' },
    { label: 'Licenses at stake (proxy for revenue)', value: atStake, hint: 'Licenses on open High and Medium priority opportunities. Licenses stand in for revenue, which is not in the data.' },
    { label: 'Escalated to the team lead', value: escalated, hint: 'Customers with an open escalation, including ones waiting more than 2 days for a response' },
  ]
  return (
    <section aria-label="Summary" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      {tiles.map((t) => (
        <div key={t.label} title={t.hint} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-3xl font-bold tabular-nums text-slate-900">{t.value}</div>
          <div className="mt-1 text-xs font-medium leading-snug text-slate-600">{t.label}</div>
        </div>
      ))}
    </section>
  )
}

function Card({ row, onOpen }: { row: Row; onOpen: (id: string) => void }) {
  const { now, getStaff } = useStore()
  const a = row.analysis
  const c = a.customer
  const touched = row.lastTouch
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md" aria-label={`${c.name}, ${a.priority} priority ${a.opportunityType}`}>
      <div className="flex flex-wrap items-center gap-2">
        <PriorityBadge priority={a.priority} score={a.scores.overall} />
        <TypeBadge type={a.opportunityType} />
        {row.escalation && <span className="inline-flex items-center rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800 ring-1 ring-inset ring-violet-200">⚑ Escalated</span>}
        <DriftChip analysis={a} mini />
        <span className="ml-auto"><StatusChip status={row.status} /></span>
      </div>
      <div className="mt-2">
        <button type="button" onClick={() => onOpen(c.id)} className="text-left text-lg font-semibold text-slate-900 hover:text-indigo-700 hover:underline">
          {c.name}
        </button>
        <p className="text-sm text-slate-500">
          {c.product} {c.version} · {c.licenses} licenses · Maintenance {c.maintenance.toLowerCase()}
        </p>
      </div>
      <p className="mt-2 text-sm text-slate-800"><span className="font-semibold">Why now: </span>{whyNow(a)}</p>
      <div className="mt-3 grid grid-cols-3 gap-3">
        <ScoreBar label="Urgency" value={a.scores.urgency} compact />
        <ScoreBar label="Intent" value={a.scores.intent} compact />
        <ScoreBar label="Impact" value={a.scores.impact} compact />
      </div>
      <LikelihoodMini likelihood={row.likelihood} />
      {row.escalation && (
        <p className="mt-3 rounded-md bg-violet-50 px-2.5 py-1.5 text-xs text-violet-900">
          <span className="font-semibold">Escalated</span> to {row.rep.name}, raised by {row.raisedBy?.name}: {row.escalation.reason}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Avatar staff={row.rep} />
          <div>
            <div className="text-sm font-medium text-slate-800">{row.rep.name}</div>
            <div>{touched ? `Last touched by ${getStaff(touched.staffId).name}, ${timeAgo(touched.at, now)}` : 'Not touched yet'}</div>
          </div>
        </div>
        <button type="button" className={btnPrimary} onClick={() => onOpen(c.id)}>
          {playbook(a).nextActionLabel} <span aria-hidden>→</span>
        </button>
      </div>
    </article>
  )
}

export function Navigator({ onOpen, onToast, initialStatus = null }: { onOpen: (id: string) => void; onToast: (message: string) => void; initialStatus?: EngagementStatus | null }) {
  const { rows, user, can, staff } = useStore()
  const [type, setType] = useState<OpportunityType | ''>('')
  const [status, setStatus] = useState<EngagementStatus | null>(initialStatus)
  const [repId, setRepId] = useState('')
  const [band, setBand] = useState<LikelihoodState | ''>('')
  const [mine, setMine] = useState(can.defaultMine)
  const [sort, setSort] = useState<Sort>('priority')
  const [view, setView] = useState<'list' | 'map'>('list')

  // Arriving from a Today tile or donut slice pre-selects that status.
  useEffect(() => setStatus(initialStatus), [initialStatus])

  // Switching user resets "mine only" to that role's default.
  useEffect(() => setMine(can.defaultMine), [user.id, can.defaultMine])

  const visible = useMemo(() => {
    let r = rows.filter(
      (x) =>
        (!type || x.analysis.opportunityType === type) &&
        (!status || x.status === status) &&
        (!repId || x.rep.id === repId) &&
        (!band || x.likelihood.best.band === band) &&
        (!mine || x.rep.id === user.id),
    )
    if (sort === 'licenses') r = [...r].sort((a, b) => b.analysis.customer.licenses - a.analysis.customer.licenses)
    if (sort === 'likelihood') r = [...r].sort((a, b) => b.likelihood.best.score - a.likelihood.best.score)
    if (sort === 'urgency') r = [...r].sort((a, b) => b.analysis.scores.urgency - a.analysis.scores.urgency)
    return r
  }, [rows, type, status, repId, band, mine, sort, user.id])

  const filtersActive = !!(type || status || repId || band || mine)
  const clear = () => {
    setType('')
    setStatus(null)
    setRepId('')
    setBand('')
    setMine(false)
  }
  const sel = 'rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800 shadow-sm'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Customers</h1>
        <UploadCustomers onResult={onToast} />
      </div>
      <SummaryStrip rows={rows} />
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <label className="text-xs font-medium text-slate-600">
              Opportunity type
              <select className={`${sel} mt-1 block`} value={type} onChange={(e) => setType(e.target.value as OpportunityType | '')}>
                <option value="">All types</option>
                {OPP_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">
              Status
              <select className={`${sel} mt-1 block`} value={status ?? ''} onChange={(e) => setStatus((e.target.value || null) as EngagementStatus | null)}>
                <option value="">All statuses</option>
                {(['To approach', 'Approached', 'Follow-up due', 'Delayed', 'Escalated', 'Closed / Won'] as const).map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">
              Assigned rep
              <select className={`${sel} mt-1 block`} value={repId} onChange={(e) => setRepId(e.target.value)}>
                <option value="">Everyone</option>
                {staff.filter((s) => s.role !== 'Read-only (Exec)').map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">
              Likelihood to act
              <select className={`${sel} mt-1 block`} value={band} onChange={(e) => setBand(e.target.value as LikelihoodState | '')} title="Best of the upgrade and renew likelihoods. Estimate based on activity signals, not a trained model.">
                <option value="">Any likelihood</option>
                {(['High', 'Medium', 'Low', 'Won', 'Lost'] as const).map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">
              Sort by
              <select className={`${sel} mt-1 block`} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="priority">Priority</option>
                <option value="licenses">License count</option>
                <option value="urgency">Urgency</option>
                <option value="likelihood">Likelihood to act</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="h-4 w-4 accent-indigo-600" />
              Mine only
            </label>
            <div className="ml-auto flex items-center gap-2">
              <div role="group" aria-label="View" className="inline-flex overflow-hidden rounded-lg border border-slate-300">
                {(['list', 'map'] as const).map((v) => (
                  <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`px-3 py-2 text-sm font-medium ${view === v ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'}`}>
                    {v === 'list' ? 'List' : 'Map'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="text-sm text-slate-600" aria-live="polite">
            Showing {visible.length} of {rows.length} customers, ranked by {sort === 'priority' ? 'priority score' : sort === 'licenses' ? 'license count' : sort === 'likelihood' ? 'likelihood to act (best of upgrade and renew)' : 'urgency'}.
          </p>

          {visible.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="font-semibold text-slate-800">No customers match these filters.</p>
              <p className="mt-1 text-sm text-slate-500">
                {mine ? `Nothing is assigned to ${user.name} with these filters. ` : ''}Try removing a filter.
              </p>
              {filtersActive && <button type="button" className={`${btnSecondary} mt-4`} onClick={clear}>Clear filters</button>}
            </div>
          ) : view === 'map' ? (
            <BubbleMap rows={visible} onOpen={onOpen} />
          ) : (
            <ol className="space-y-3">
              {visible.map((r) => (
                <li key={r.analysis.customer.id}><Card row={r} onOpen={onOpen} /></li>
              ))}
            </ol>
          )}
        </div>
        <aside className="space-y-4 lg:col-span-4">
          <PipelineDonut rows={rows} selected={status} onSelect={setStatus} />
          <ActivityFeed onOpen={onOpen} />
        </aside>
      </div>
    </div>
  )
}

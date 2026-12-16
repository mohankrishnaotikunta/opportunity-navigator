import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDateTime, timeAgo } from '../lib/format'
import { historyText, useStore } from '../lib/store'
import { ACTION_TYPES, type HistoryEntry, type Staff } from '../lib/types'
import { isTouch } from '../lib/status'
import { DENIED_REASON } from '../lib/permissions'
import { Avatar, Gate, PriorityBadge, StatusChip, btnSecondary } from './ui'

const sel = 'mt-1 block rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800 shadow-sm'

function HistoryTable({ entries, onOpen, showStaff = true }: { entries: HistoryEntry[]; onOpen: (id: string) => void; showStaff?: boolean }) {
  const { getStaff, now, customerName } = useStore()
  if (entries.length === 0)
    return <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">No activity matches these filters.</p>
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full min-w-[640px] text-left text-sm">
        <caption className="sr-only">Staff activity history, newest first</caption>
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="px-4 py-2">When</th>
            {showStaff && <th scope="col" className="px-4 py-2">Staff</th>}
            <th scope="col" className="px-4 py-2">Customer</th>
            <th scope="col" className="px-4 py-2">Action</th>
            <th scope="col" className="px-4 py-2">Note</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {entries.map((e) => {
            const s = getStaff(e.staffId)
            return (
              <tr key={e.id} className="align-top">
                <td className="whitespace-nowrap px-4 py-2 text-slate-600" title={formatDateTime(e.at)}>{timeAgo(e.at, now)}</td>
                {showStaff && (
                  <td className="px-4 py-2">
                    <a href={`#/staff/${s.id}`} className="inline-flex items-center gap-2 font-medium text-slate-800 hover:underline"><Avatar staff={s} size={20} />{s.name}</a>
                  </td>
                )}
                <td className="px-4 py-2"><button type="button" onClick={() => onOpen(e.customerId)} className="font-medium text-indigo-700 hover:underline">{customerName(e.customerId)}</button></td>
                <td className="px-4 py-2 text-slate-800">{historyText(e, getStaff)}</td>
                <td className="px-4 py-2 text-slate-600">{e.note || '—'}{e.followUpDate ? <span className="block text-xs text-slate-500">Follow-up {e.followUpDate}</span> : null}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function ActivityPage({ onOpen }: { onOpen: (id: string) => void }) {
  const { history, staff, customers } = useStore()
  const [staffId, setStaffId] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [type, setType] = useState('')
  const filtered = useMemo(
    () => history.filter((e) => (!staffId || e.staffId === staffId) && (!customerId || e.customerId === customerId) && (!type || e.type === type)),
    [history, staffId, customerId, type],
  )
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Activity</h1>
        <p className="text-sm text-slate-600">Every action by every staff member. The history is append-only: entries can never be edited or deleted.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <label className="text-xs font-medium text-slate-600">Staff
          <select className={sel} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
            <option value="">Everyone</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></label>
        <label className="text-xs font-medium text-slate-600">Customer
          <select className={sel} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">All customers</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        <label className="text-xs font-medium text-slate-600">Action type
          <select className={sel} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All actions</option>
            {[...ACTION_TYPES, 'Quote opened', 'Reassigned', 'Escalation accepted', 'Sent back with guidance', 'Escalation resolved'].map((t) => <option key={t}>{t}</option>)}
          </select></label>
        {(staffId || customerId || type) && <button type="button" className={btnSecondary} onClick={() => { setStaffId(''); setCustomerId(''); setType('') }}>Clear filters</button>}
        <p className="ml-auto text-sm text-slate-600" aria-live="polite">{filtered.length} of {history.length} entries</p>
      </div>
      <ImportLog />
      <HistoryTable entries={filtered} onOpen={onOpen} />
      <IdeaLog />
    </div>
  )
}

/** Customer-data imports: who, which file, how many. The newest can be undone. */
function ImportLog() {
  const { imports, undoableImport, undoImport, getStaff, now, can } = useStore()
  if (imports.length === 0) return null
  return (
    <section aria-labelledby="importlog-h">
      <h2 id="importlog-h" className="mb-2 text-sm font-semibold text-slate-900">Customer imports</h2>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
        {imports.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
            <span>
              <span className="font-semibold text-slate-800">{getStaff(i.staffId).name}</span> · Imported customers · <span className="font-medium">{i.fileName}</span>
              <span className="text-slate-600"> · {i.added.length} added, {i.updated.length} updated, {i.skipped} skipped, {i.invalid} left out</span>
              {i.undoneAt && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">Undone {timeAgo(i.undoneAt, now)}</span>}
              <span className="block text-xs text-slate-500" title={formatDateTime(i.at)}>{timeAgo(i.at, now)}</span>
            </span>
            {undoableImport?.id === i.id && (
              <Gate allowed={can.importData} reason={DENIED_REASON.importData}>
                <button type="button" className={btnSecondary} onClick={() => undoImport(i.id)}>Undo import</button>
              </Gate>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Visible log of idea submissions, status changes and decisions. The author of an anonymous idea shows as Anonymous. */
function IdeaLog() {
  const { ideaEvents, ideas, now } = useStore()
  return (
    <section aria-labelledby="idealog-h">
      <h2 id="idealog-h" className="mb-2 text-sm font-semibold text-slate-900">Idea activity</h2>
      {ideaEvents.length === 0 ? <p className="text-sm text-slate-500">No idea activity yet.</p> : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
          {ideaEvents.map((e) => {
            const idea = ideas.find((i) => i.id === e.ideaId)
            return (
              <li key={e.id} className="px-4 py-2 text-sm">
                <span className="font-semibold text-slate-800">{e.actorLabel}</span> · {e.type}
                {idea && <> · <a href="#/ideas" className="text-indigo-700 hover:underline">{idea.problem.length > 60 ? `${idea.problem.slice(0, 59)}…` : idea.problem}</a></>}
                {e.note && <span className="text-slate-600"> · {e.note}</span>}
                <span className="block text-xs text-slate-500" title={formatDateTime(e.at)}>{timeAgo(e.at, now)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export function StaffProfile({ staffId, onOpen }: { staffId: string; onOpen: (id: string) => void }) {
  const { staff, history, rows } = useStore()
  const person: Staff | undefined = staff.find((s) => s.id === staffId)
  if (!person) return <p>Unknown staff member. <a className="text-indigo-700 underline" href="#/activity">Back to activity</a></p>
  const mine = history.filter((e) => e.staffId === person.id)
  const assigned = rows.filter((r) => r.rep.id === person.id)
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <Avatar staff={person} size={56} />
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{person.name}</h1>
          <p className="text-sm text-slate-600">{person.role} · {mine.length} actions logged · {assigned.length} accounts assigned</p>
        </div>
        <label className="ml-auto text-xs font-medium text-slate-600">View profile
          <select className={sel} value={person.id} onChange={(e) => { window.location.hash = `#/staff/${e.target.value}` }}>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select></label>
      </div>
      <section aria-labelledby="assigned-h">
        <h2 id="assigned-h" className="mb-2 text-sm font-semibold text-slate-900">Assigned accounts</h2>
        {assigned.length === 0 ? <p className="text-sm text-slate-500">No accounts assigned.</p> : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {assigned.map((r) => (
              <li key={r.analysis.customer.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
                <button type="button" onClick={() => onOpen(r.analysis.customer.id)} className="text-left font-medium text-indigo-700 hover:underline">{r.analysis.customer.name}</button>
                <span className="flex items-center gap-2"><StatusChip status={r.status} /><PriorityBadge priority={r.analysis.priority} /></span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="hist-h">
        <h2 id="hist-h" className="mb-2 text-sm font-semibold text-slate-900">History</h2>
        <HistoryTable entries={mine} onOpen={onOpen} showStaff={false} />
      </section>
    </div>
  )
}

export function TeamDashboard({ onOpen }: { onOpen: (id: string) => void }) {
  const { staff, history, rows } = useStore()
  const reps = staff.filter((s) => s.role !== 'Read-only (Exec)')
  const data = reps.map((s) => ({
    name: s.name.split(' ')[0],
    'Actions logged': history.filter((e) => e.staffId === s.id && isTouch(e)).length,
    'Delayed accounts': rows.filter((r) => r.rep.id === s.id && r.status === 'Delayed').length,
  }))
  const delayed = rows.filter((r) => r.status === 'Delayed')
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Team dashboard</h1>
        <p className="text-sm text-slate-600">Outreach actions and delayed accounts per rep. An account is delayed when it has not been touched for more than 7 days, or a follow-up date has passed.</p>
      </div>
      <section aria-labelledby="team-chart-h" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 id="team-chart-h" className="text-sm font-semibold text-slate-900">Actions and delayed accounts per rep</h2>
        <div className="mt-2 h-64" role="img" aria-label={`Bar chart per rep. ${data.map((d) => `${d.name}: ${d['Actions logged']} actions, ${d['Delayed accounts']} delayed`).join('; ')}.`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} accessibilityLayer={false}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--color-slate-600)' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'var(--color-slate-600)' }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="Actions logged" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Delayed accounts" fill="#be123c" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="sr-only">Per-rep workload</caption>
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr><th scope="col" className="px-4 py-2">Rep</th><th scope="col" className="px-4 py-2">Role</th><th scope="col" className="px-4 py-2">Accounts</th><th scope="col" className="px-4 py-2">Actions</th><th scope="col" className="px-4 py-2">Delayed</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {reps.map((s, i) => (
              <tr key={s.id}>
                <td className="px-4 py-2"><a href={`#/staff/${s.id}`} className="inline-flex items-center gap-2 font-medium text-slate-800 hover:underline"><Avatar staff={s} size={20} />{s.name}</a></td>
                <td className="px-4 py-2 text-slate-600">{s.role}</td>
                <td className="px-4 py-2 tabular-nums">{rows.filter((r) => r.rep.id === s.id).length}</td>
                <td className="px-4 py-2 tabular-nums">{data[i]['Actions logged']}</td>
                <td className="px-4 py-2 tabular-nums">{data[i]['Delayed accounts']}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section aria-labelledby="delayed-h">
        <h2 id="delayed-h" className="mb-2 text-sm font-semibold text-slate-900">Delayed accounts</h2>
        {delayed.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">Nothing is delayed. Nice work.</p> : (
          <ul className="space-y-2">
            {delayed.map((r) => (
              <li key={r.analysis.customer.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
                <span><button type="button" onClick={() => onOpen(r.analysis.customer.id)} className="font-medium text-indigo-700 hover:underline">{r.analysis.customer.name}</button> <span className="text-sm text-slate-500">· {r.rep.name}</span></span>
                <PriorityBadge priority={r.analysis.priority} score={r.analysis.scores.overall} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

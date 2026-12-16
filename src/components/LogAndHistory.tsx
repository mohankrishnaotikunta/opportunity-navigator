import { useState } from 'react'
import { formatDate, formatDateTime, timeAgo } from '../lib/format'
import { DENIED_REASON } from '../lib/permissions'
import { historyText, useStore, type Row } from '../lib/store'
import { ACTION_TYPES, type LoggableAction } from '../lib/types'
import { Avatar, btnPrimary, Gate, inputCls } from './ui'

export function LogForm({ row }: { row: Row }) {
  const { logAction, can } = useStore()
  const [type, setType] = useState<LoggableAction>('Called')
  const [note, setNote] = useState('')
  const [followUp, setFollowUp] = useState('')
  const [saved, setSaved] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (logAction(row.analysis.customer.id, type, note, followUp)) {
      setSaved(`Saved: ${type}. Status is now updated.`)
      setNote('')
      setFollowUp('')
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Action taken
          <select className={`${inputCls} mt-1`} value={type} onChange={(e) => { setType(e.target.value as LoggableAction); setSaved('') }} disabled={!can.log}>
            {ACTION_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Follow-up date <span className="font-normal text-slate-400">(optional)</span>
          <input type="date" className={`${inputCls} mt-1`} value={followUp} onChange={(e) => setFollowUp(e.target.value)} disabled={!can.log} />
        </label>
      </div>
      <label className="block text-sm font-medium text-slate-700">
        Note <span className="font-normal text-slate-400">(optional)</span>
        <textarea className={`${inputCls} mt-1`} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened? Anything the next person should know?" disabled={!can.log} />
      </label>
      <div className="flex items-center gap-3">
        <Gate allowed={can.log} reason={DENIED_REASON.log}>
          <button type="submit" className={btnPrimary}>Save action</button>
        </Gate>
        <p role="status" className="text-sm text-emerald-700">{saved}</p>
      </div>
    </form>
  )
}

export function Timeline({ row }: { row: Row }) {
  const { getStaff, now } = useStore()
  if (row.history.length === 0)
    return <p className="text-sm text-slate-500">No history yet. Log the first action above.</p>
  return (
    <ol className="space-y-4 border-l-2 border-slate-200 pl-4">
      {row.history.map((e) => {
        const s = getStaff(e.staffId)
        return (
          <li key={e.id} className="relative">
            <span aria-hidden className="absolute -left-[25px] top-0.5"><Avatar staff={s} size={16} /></span>
            <p className="text-sm text-slate-800">
              {e.type === 'Reassigned' ? (
                <><span className="font-semibold">{historyText(e, getStaff)}</span> by {s.name}</>
              ) : (
                <><span className="font-semibold">{s.name}</span> · {historyText(e, getStaff)}</>
              )}
            </p>
            {e.note && <p className="mt-0.5 rounded-md bg-slate-50 p-2 text-sm text-slate-700">{e.note}</p>}
            {e.followUpDate && <p className="text-xs text-slate-600">Follow-up: {formatDate(e.followUpDate)}</p>}
            <p className="text-xs text-slate-500" title={formatDateTime(e.at)}>{timeAgo(e.at, now)} · {formatDateTime(e.at)}</p>
          </li>
        )
      })}
    </ol>
  )
}

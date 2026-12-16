import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { ACTION_TYPES, type LoggableAction } from '../lib/types'
import { btnPrimary, btnSecondary, inputCls } from './ui'

/** The 10-second log: what did you do, and a note if you want. */
export function QuickLog({ customerId, customerName, onClose, onSaved, mode = 'done' }: { customerId: string; customerName: string; onClose: () => void; onSaved?: () => void; mode?: 'done' | 'log' }) {
  const { logAction } = useStore()
  const [type, setType] = useState<LoggableAction>('Called')
  const [note, setNote] = useState('')
  const [followUp, setFollowUp] = useState('')
  const first = useRef<HTMLSelectElement>(null)
  useEffect(() => {
    first.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (logAction(customerId, type, note, followUp)) {
      onSaved?.()
      onClose()
    }
  }
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} role="dialog" aria-modal="true" data-modal="true" aria-label={`Log what you did for ${customerName}`} className="w-full max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{mode === 'done' ? `Done with ${customerName}` : `Log an action for ${customerName}`}</h2>
          <p className="text-sm text-slate-600">Tell us what you did. It takes a few seconds.</p>
        </div>
        <label className="block text-sm font-medium text-slate-700">
          What did you do?
          <select ref={first} className={`${inputCls} mt-1`} value={type} onChange={(e) => setType(e.target.value as LoggableAction)}>
            {ACTION_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Note <span className="font-normal text-slate-500">(optional)</span>
          <textarea className={`${inputCls} mt-1`} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything the next person should know?" />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Follow up on <span className="font-normal text-slate-500">(optional)</span>
          <input type="date" className={`${inputCls} mt-1`} value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className={btnSecondary} onClick={onClose}>Cancel</button>
          <button type="submit" className={btnPrimary}>{mode === 'done' ? 'Save and mark done' : 'Save action'}</button>
        </div>
      </form>
    </div>
  )
}

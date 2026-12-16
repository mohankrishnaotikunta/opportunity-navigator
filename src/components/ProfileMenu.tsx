import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { ChevronIcon } from './icons'
import { TuneScoringDialog } from './TuneScoring'
import { DENIED_REASON } from '../lib/permissions'
import { Avatar, btnSecondary, Gate } from './ui'

/** Top-right menu: who you are, switch user, scoring weights, reset demo. */
export function ProfileMenu({ onImport }: { onImport: () => void }) {
  const { user, staff, setUser, resetDemo, can } = useStore()
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [tuning, setTuning] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [open])

  const close = () => { setOpen(false); setConfirming(false) }
  const item = 'block w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-800 hover:bg-slate-100'

  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white py-1 pl-1 pr-2 hover:bg-slate-50">
        <Avatar staff={user} size={32} />
        <span className="hidden text-left leading-tight sm:block">
          <span className="block text-sm font-semibold text-slate-900">{user.name.split(' ')[0]}</span>
          <span className="block text-xs text-slate-600">{user.role}</span>
        </span>
        <ChevronIcon size={16} />
        <span className="sr-only">Open profile menu</span>
      </button>
      {open && (
        <div role="menu" aria-label="Profile" className="absolute right-0 z-40 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="flex items-center gap-3 px-3 py-2">
            <Avatar staff={user} size={40} />
            <div>
              <p className="font-semibold text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-600">{user.role}</p>
            </div>
          </div>
          <div className="border-t border-slate-100 px-3 py-2">
            <label className="text-xs font-medium text-slate-600">
              Switch user (demo login)
              <select value={user.id} onChange={(e) => { setUser(e.target.value); close() }} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900">
                {staff.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.role}</option>)}
              </select>
            </label>
          </div>
          <div className="border-t border-slate-100 pt-1">
            <a role="menuitem" href={`#/staff/${user.id}`} className={item} onClick={close}>My profile and activity</a>
            <div className="px-1">
              <Gate allowed={can.importData} reason={DENIED_REASON.importData}>
                <button role="menuitem" type="button" className={item} onClick={() => { close(); onImport() }}>Import customers</button>
              </Gate>
            </div>
            <button role="menuitem" type="button" className={item} onClick={() => { close(); setTuning(true) }}>Tune scoring</button>
          </div>
          <div className="border-t border-slate-100 px-3 pt-2 pb-1">
            {confirming ? (
              <div className="text-sm">
                <p className="mb-2 text-slate-800">Reset all demo data?</p>
                <div className="flex gap-2">
                  <button className={btnSecondary} onClick={() => { resetDemo(); close() }}>Yes, reset</button>
                  <button className={btnSecondary} onClick={() => setConfirming(false)}>Cancel</button>
                </div>
              </div>
            ) : (
              <button role="menuitem" type="button" className="text-sm font-medium text-red-700 hover:underline" onClick={() => setConfirming(true)}>Reset demo data</button>
            )}
          </div>
        </div>
      )}
      {tuning && <TuneScoringDialog onClose={() => setTuning(false)} />}
    </div>
  )
}

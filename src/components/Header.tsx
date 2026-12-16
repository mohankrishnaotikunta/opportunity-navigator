import { useState } from 'react'
import { useStore } from '../lib/store'
import { Avatar, btnSecondary, LiveDot } from './ui'

export function Header({ hash }: { hash: string }) {
  const { user, staff, setUser, can, resetDemo } = useStore()
  const [confirming, setConfirming] = useState(false)
  const links = [
    { href: '#/', label: 'Navigator', active: hash === '#/' || hash === '' },
    ...(can.teamDashboard ? [{ href: '#/team', label: 'Team', active: hash === '#/team' }] : []),
    { href: '#/activity', label: 'Activity', active: hash === '#/activity' },
    { href: `#/staff/${user.id}`, label: 'My profile', active: hash.startsWith('#/staff') },
  ]
  return (
    <header className="z-20 md:sticky md:top-0 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <a href="#/" className="flex items-center gap-2 font-bold text-slate-900">
          <span aria-hidden className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">◆</span>
          <span>Opportunity Navigator</span>
        </a>
        <nav aria-label="Main" className="flex gap-1">
          {links.map((l) => (
            <a key={l.href} href={l.href} aria-current={l.active ? 'page' : undefined} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${l.active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <LiveDot />
          <div className="flex items-center gap-2">
            <Avatar staff={user} size={28} />
            <label className="text-xs text-slate-500">
              <span className="sr-only">Signed in as</span>
              <select
                value={user.id}
                onChange={(e) => setUser(e.target.value)}
                aria-label="Switch user (simulated login)"
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium text-slate-800"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} · {s.role}</option>
                ))}
              </select>
            </label>
          </div>
          {confirming ? (
            <span className="flex items-center gap-2 text-sm">
              Reset all demo data?
              <button className={btnSecondary} onClick={() => { resetDemo(); setConfirming(false) }}>Yes, reset</button>
              <button className={btnSecondary} onClick={() => setConfirming(false)}>Cancel</button>
            </span>
          ) : (
            <button type="button" className={btnSecondary} onClick={() => setConfirming(true)}>Reset demo data</button>
          )}
        </div>
      </div>
      <p className="sr-only">Signed in as {user.name}, role {user.role}. {can.log ? '' : 'Read-only access.'}</p>
    </header>
  )
}

import { useState } from 'react'
import { useStore } from '../lib/store'
import { LightbulbIcon } from './Ideas'
import { ThemeToggle } from './ThemeToggle'
import { Avatar, btnSecondary, LiveDot } from './ui'

export function Header({ hash, onToggleChat, chatOpen, onDropIdea }: { hash: string; onToggleChat: () => void; chatOpen: boolean; onDropIdea: () => void }) {
  const { user, staff, setUser, can, resetDemo, unread, pendingEscalations, ideaNotices } = useStore()
  const [confirming, setConfirming] = useState(false)
  const links = [
    { href: '#/', label: 'Navigator', active: hash === '#/' || hash === '' },
    { href: '#/analytics', label: 'Analytics', active: hash === '#/analytics' },
    ...(can.manageEscalations || can.teamDashboard
      ? [{ href: '#/escalations', label: 'Escalations', active: hash === '#/escalations', badge: pendingEscalations }]
      : []),
    ...(can.teamDashboard ? [{ href: '#/team', label: 'Team', active: hash === '#/team' }] : []),
    { href: '#/ideas', label: 'Ideas', active: hash === '#/ideas', badge: ideaNotices },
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
              {'badge' in l && l.badge ? (
                <span aria-label={`${l.badge} pending`} className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-violet-600 px-1.5 text-xs font-bold text-white">{l.badge}</span>
              ) : null}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <LiveDot />
          <ThemeToggle />
          <button
            type="button"
            onClick={onDropIdea}
            title={can.ideas ? 'Share an idea right now' : 'Your role is read-only, so you cannot post ideas'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
          >
            <LightbulbIcon size={18} /> Drop an idea
          </button>
          <button
            type="button"
            onClick={onToggleChat}
            aria-expanded={chatOpen}
            aria-label={`Team messages${unread.total ? `, ${unread.total} unread` : ''}`}
            title="Team messages (simulated, local to this browser)"
            className="relative rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
          >
            <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
            {unread.total > 0 && (
              <span aria-hidden className="absolute -right-1.5 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">{unread.total}</span>
            )}
          </button>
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

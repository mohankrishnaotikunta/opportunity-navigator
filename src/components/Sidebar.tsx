import type { ReactNode } from 'react'
import type { Section } from '../lib/routes'
import { useStore } from '../lib/store'
import { BuildingIcon, ChartIcon, ClockIcon, SunIcon, UsersIcon } from './icons'

const ITEMS: { section: Section; href: string; label: string; icon: ReactNode }[] = [
  { section: 'today', href: '#/', label: 'Today', icon: <SunIcon /> },
  { section: 'customers', href: '#/customers', label: 'Customers', icon: <BuildingIcon /> },
  { section: 'team', href: '#/team', label: 'Team', icon: <UsersIcon /> },
  { section: 'insights', href: '#/insights', label: 'Insights', icon: <ChartIcon /> },
  { section: 'activity', href: '#/activity', label: 'Activity', icon: <ClockIcon /> },
]

function useBadges(): Partial<Record<Section, number>> {
  const { unread, pendingEscalations, ideaNotices, can } = useStore()
  return { team: unread.total + ideaNotices + (can.manageEscalations ? pendingEscalations : 0) }
}

/** Five items, always icon plus label. Left rail on desktop, bottom bar on phones. */
export function Sidebar({ current }: { current: Section }) {
  const badges = useBadges()
  const link = (i: (typeof ITEMS)[number], bar: boolean) => {
    const active = i.section === current
    const n = badges[i.section] ?? 0
    return (
      <a
        key={i.section}
        href={i.href}
        aria-current={active ? 'page' : undefined}
        className={`relative flex items-center gap-3 rounded-xl text-base font-semibold ${bar ? 'flex-1 flex-col gap-0.5 py-2 text-xs' : 'px-4 py-3'} ${active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700 hover:bg-slate-100'}`}
      >
        {i.icon}
        <span>{i.label}</span>
        {n > 0 && (
          <span aria-label={`${n} new`} className={`inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white ${bar ? 'absolute right-[22%] top-1' : 'ml-auto'}`}>{n}</span>
        )}
      </a>
    )
  }
  return (
    <>
      <nav aria-label="Main" className="hidden w-60 shrink-0 flex-col gap-1 border-r border-slate-200 bg-white p-3 md:sticky md:top-0 md:flex md:h-screen">
        <a href="#/" className="mb-4 flex items-center gap-2 px-2 py-2 font-bold text-slate-900">
          <span aria-hidden className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">◆</span>
          <span className="leading-tight">Opportunity<br />Navigator</span>
        </a>
        {ITEMS.map((i) => link(i, false))}
      </nav>
      <nav aria-label="Main (mobile)" className="fixed inset-x-0 bottom-0 z-30 flex gap-1 border-t border-slate-200 bg-white p-1 md:hidden">
        {ITEMS.map((i) => link(i, true))}
      </nav>
    </>
  )
}

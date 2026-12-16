import type { TeamTab } from '../lib/routes'
import { TEAM_THREAD } from '../lib/constants'
import { useState } from 'react'
import { SEED_CUSTOMERS } from '../lib/seed'
import { useStore } from '../lib/store'
import { SIMULATED_NOTE, ThreadView } from './Chat'
import { EscalationsPage } from './Escalation'
import { IdeasPage } from './Ideas'
import { TeamDashboard } from './Pages'

function ChatPage() {
  const { messages, unread } = useStore()
  const [thread, setThread] = useState<string>(TEAM_THREAD)
  const last = (id: string) => messages.filter((m) => m.threadId === id).sort((a, b) => b.at.localeCompare(a.at))[0]
  const list = [{ id: TEAM_THREAD, name: '# Team channel' }, ...SEED_CUSTOMERS.map((c) => ({ id: c.id, name: c.name }))]
  const title = list.find((t) => t.id === thread)?.name ?? thread
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <ul aria-label="Conversations" className="space-y-1 rounded-xl border border-slate-200 bg-white p-2 shadow-sm md:col-span-1">
        {list.map((t) => (
          <li key={t.id}>
            <button type="button" aria-current={thread === t.id} onClick={() => setThread(t.id)} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left ${thread === t.id ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900">{t.name}</span>
                <span className="block truncate text-xs text-slate-600">{last(t.id)?.text ?? 'No messages yet'}</span>
              </span>
              {(unread.byThread[t.id] ?? 0) > 0 && <span aria-label={`${unread.byThread[t.id]} unread`} className="inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{unread.byThread[t.id]}</span>}
            </button>
          </li>
        ))}
      </ul>
      <section className="md:col-span-2" aria-label={`Conversation: ${title}`}>
        <h2 className="mb-2 text-lg font-semibold text-slate-900">{title}</h2>
        <p className="mb-2 rounded-md bg-amber-50 px-3 py-1.5 text-xs text-amber-900">{SIMULATED_NOTE}</p>
        <ThreadView key={thread} threadId={thread} height="h-96" />
      </section>
    </div>
  )
}

const TABS: { tab: TeamTab; label: string }[] = [
  { tab: 'chat', label: 'Chat' },
  { tab: 'escalations', label: 'Escalations' },
  { tab: 'ideas', label: 'Ideas' },
  { tab: 'performance', label: 'Team performance' },
]

/** Everything that is about working together, in one place. */
export function TeamHub({ tab, onOpen, onDropIdea }: { tab: TeamTab; onOpen: (id: string) => void; onDropIdea: () => void }) {
  const { can, pendingEscalations, unread, ideaNotices } = useStore()
  const badge: Partial<Record<TeamTab, number>> = { chat: unread.total, escalations: can.manageEscalations ? pendingEscalations : 0, ideas: ideaNotices }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Team</h1>
      <nav aria-label="Team sections" className="flex flex-wrap gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <a key={t.tab} href={`#/team/${t.tab}`} aria-current={t.tab === tab ? 'page' : undefined} className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${t.tab === tab ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
            {t.label}
            {(badge[t.tab] ?? 0) > 0 && <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-violet-600 px-1.5 text-xs font-bold text-white">{badge[t.tab]}</span>}
          </a>
        ))}
      </nav>
      {tab === 'chat' && <ChatPage />}
      {tab === 'escalations' && <EscalationsPage onOpen={onOpen} />}
      {tab === 'ideas' && <IdeasPage onOpenCustomer={onOpen} onDropIdea={onDropIdea} />}
      {tab === 'performance' &&
        (can.teamDashboard ? (
          <TeamDashboard onOpen={onOpen} />
        ) : (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700">Team performance is available to Sales Managers and Execs. Switch user from the profile menu (top right) to see it.</p>
        ))}
    </div>
  )
}

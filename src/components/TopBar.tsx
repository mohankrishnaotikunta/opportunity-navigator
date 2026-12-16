import { useState } from 'react'
import { useStore } from '../lib/store'
import { ChatIcon } from './icons'
import { GlobalSearch } from './GlobalSearch'
import { LightbulbIcon } from './Ideas'
import { ThemeToggle } from './ThemeToggle'
import { ProfileMenu } from './ProfileMenu'
import { LiveDot } from './ui'

export function TopBar({ onToggleChat, chatOpen, onDropIdea, onOpenCustomer, onImport }: { onImport: () => void; onToggleChat: () => void; chatOpen: boolean; onDropIdea: () => void; onOpenCustomer: (id: string) => void }) {
  const { can, unread, user } = useStore()
  // On phones an open search takes the whole bar, so the other controls step aside.
  const [searching, setSearching] = useState(false)
  const away = searching ? 'hidden sm:flex' : ''
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <a href="#/" className={`flex items-center gap-2 font-bold text-slate-900 md:hidden ${searching ? 'hidden' : ''}`} aria-label="Opportunity Navigator, Today">
          <span aria-hidden className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">◆</span>
        </a>
        <div className={`min-w-0 ${searching ? 'flex-1 sm:flex-none' : ''}`}><GlobalSearch onOpen={onOpenCustomer} onExpandedChange={setSearching} /></div>
        <div className={`flex-1 ${searching ? 'hidden sm:block' : ''}`} />
        <span className="hidden lg:block"><LiveDot /></span>
        <span className={`flex ${away}`}><ThemeToggle /></span>
        <button
          type="button"
          onClick={onDropIdea}
          title={can.ideas ? 'Share an idea right now' : 'Your role is read-only, so you cannot post ideas'}
          className={`items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 ${searching ? 'hidden sm:inline-flex' : 'inline-flex'}`}
        >
          <LightbulbIcon size={18} /> <span className="hidden sm:inline">Drop an idea</span>
          <span className="sr-only sm:hidden">Drop an idea</span>
        </button>
        <button
          type="button"
          onClick={onToggleChat}
          aria-expanded={chatOpen}
          aria-label={`Team messages${unread.total ? `, ${unread.total} unread` : ''}`}
          title="Team messages (simulated, local to this browser)"
          className={`relative rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50 ${searching ? 'hidden sm:block' : ''}`}
        >
          <ChatIcon size={20} />
          {unread.total > 0 && <span aria-hidden className="absolute -right-1.5 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">{unread.total}</span>}
        </button>
        <span className={`flex ${away}`}><ProfileMenu onImport={onImport} /></span>
      </div>
      <p className="sr-only">Signed in as {user.name}, role {user.role}. {can.log ? '' : 'Read-only access.'}</p>
    </header>
  )
}

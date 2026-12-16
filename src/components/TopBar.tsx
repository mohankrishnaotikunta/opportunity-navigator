import { useStore } from '../lib/store'
import { ChatIcon } from './icons'
import { GlobalSearch } from './GlobalSearch'
import { LightbulbIcon } from './Ideas'
import { ProfileMenu } from './ProfileMenu'
import { LiveDot } from './ui'

export function TopBar({ onToggleChat, chatOpen, onDropIdea, onOpenCustomer }: { onToggleChat: () => void; chatOpen: boolean; onDropIdea: () => void; onOpenCustomer: (id: string) => void }) {
  const { can, unread, user } = useStore()
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <a href="#/" className="flex items-center gap-2 font-bold text-slate-900 md:hidden" aria-label="Opportunity Navigator, Today">
          <span aria-hidden className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">◆</span>
        </a>
        <div className="min-w-0 flex-1"><GlobalSearch onOpen={onOpenCustomer} /></div>
        <span className="hidden lg:block"><LiveDot /></span>
        <button
          type="button"
          onClick={onDropIdea}
          title={can.ideas ? 'Share an idea right now' : 'Your role is read-only, so you cannot post ideas'}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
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
          className="relative rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
        >
          <ChatIcon size={20} />
          {unread.total > 0 && <span aria-hidden className="absolute -right-1.5 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">{unread.total}</span>}
        </button>
        <ProfileMenu />
      </div>
      <p className="sr-only">Signed in as {user.name}, role {user.role}. {can.log ? '' : 'Read-only access.'}</p>
    </header>
  )
}

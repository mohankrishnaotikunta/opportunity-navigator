import { useCallback, useEffect, useState } from 'react'
import { Navigator } from './components/Navigator'
import { Header } from './components/Header'
import { ActivityPage, StaffProfile, TeamDashboard } from './components/Pages'
import { useStore } from './lib/store'
import { DetailPanel } from './components/DetailPanel'
import { AnalyticsPage } from './components/Analytics'
import { ChatDrawer } from './components/Chat'
import { EscalationsPage } from './components/Escalation'
import { IdeaForm, IdeasPage } from './components/Ideas'

export function useHash() {
  const [hash, setHash] = useState(() => window.location.hash || '#/')
  useEffect(() => {
    const on = () => setHash(window.location.hash || '#/')
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return hash
}

export default function App() {
  const hash = useHash()
  const { can } = useStore()
  const [openId, setOpenId] = useState<string | null>(null)
  const closePanel = useCallback(() => setOpenId(null), [])
  const [chatOpen, setChatOpen] = useState(false)
  const closeChat = useCallback(() => setChatOpen(false), [])
  // The idea form can open from anywhere. customerId prefills the related customer.
  const [ideaForm, setIdeaForm] = useState<{ customerId?: string } | null>(null)
  const closeIdea = useCallback(() => setIdeaForm(null), [])

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-2">Skip to content</a>
      <Header hash={hash} chatOpen={chatOpen} onToggleChat={() => setChatOpen((o) => !o)} onDropIdea={() => setIdeaForm({})} />
      <main id="main" className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {hash === '#/team' ? (
          can.teamDashboard ? <TeamDashboard onOpen={setOpenId} /> : <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700">The team dashboard is available to Sales Managers and Execs. Switch user in the header to see it. <a className="text-indigo-700 underline" href="#/">Back to Navigator</a></p>
        ) : hash === '#/analytics' ? (
          <AnalyticsPage onOpen={setOpenId} />
        ) : hash === '#/ideas' ? (
          <IdeasPage onOpenCustomer={setOpenId} onDropIdea={() => setIdeaForm({})} />
        ) : hash === '#/escalations' ? (
          <EscalationsPage onOpen={setOpenId} />
        ) : hash === '#/activity' ? (
          <ActivityPage onOpen={setOpenId} />
        ) : hash.startsWith('#/staff/') ? (
          <StaffProfile staffId={hash.slice(8)} onOpen={setOpenId} />
        ) : (
          <Navigator onOpen={setOpenId} />
        )}
        {chatOpen && <ChatDrawer onClose={closeChat} initialThread={null} />}
        {openId && <DetailPanel customerId={openId} onClose={closePanel} onSuggestIdea={(id) => setIdeaForm({ customerId: id })} />}
        {ideaForm && <IdeaForm key={ideaForm.customerId ?? 'none'} customerId={ideaForm.customerId} onClose={closeIdea} />}
      </main>
    </div>
  )
}

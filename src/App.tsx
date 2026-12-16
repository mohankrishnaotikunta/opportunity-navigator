import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigator } from './components/Navigator'
import { ActivityPage, StaffProfile } from './components/Pages'
import { DetailPanel } from './components/DetailPanel'
import { AnalyticsPage } from './components/Analytics'
import { ChatDrawer } from './components/Chat'
import { IdeaForm } from './components/Ideas'
import { Sidebar } from './components/Sidebar'
import { TeamHub } from './components/TeamHub'
import { Today } from './components/Today'
import { TopBar } from './components/TopBar'
import type { Task } from './lib/today'
import { parseRoute } from './lib/routes'
import { ImportWizard } from './components/ImportWizard'
import { Toast } from './components/Toast'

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
  const route = useMemo(() => parseRoute(hash), [hash])
  const [open, setOpen] = useState<{ id: string; task?: Task } | null>(null)
  const setOpenId = useCallback((id: string, task?: Task) => setOpen({ id, task }), [])
  const closePanel = useCallback(() => setOpen(null), [])
  // chat: null = closed, otherwise the thread to show first (null thread = the list).
  const [chat, setChat] = useState<{ thread: string | null; n: number } | null>(null)
  const closeChat = useCallback(() => setChat(null), [])
  // The idea form can open from anywhere. customerId prefills the related customer.
  const [ideaForm, setIdeaForm] = useState<{ customerId?: string } | null>(null)
  const closeIdea = useCallback(() => setIdeaForm(null), [])
  const [importOpen, setImportOpen] = useState(false)
  const [toast, setToast] = useState<{ message: string; importId?: string } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const openChat = useCallback((thread: string | null) => setChat((c) => ({ thread, n: (c?.n ?? 0) + 1 })), [])

  return (
    <div className="min-h-screen md:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-2">Skip to content</a>
      <Sidebar current={route.section} />
      <div className="min-w-0 flex-1">
        <TopBar chatOpen={!!chat} onToggleChat={() => (chat ? closeChat() : openChat(null))} onDropIdea={() => setIdeaForm({})} onOpenCustomer={setOpenId} onImport={() => setImportOpen(true)} />
        <main id="main" className="mx-auto max-w-6xl px-4 py-6 pb-28 sm:px-6 md:pb-8">
          {route.section === 'today' ? (
            <Today onOpen={setOpenId} onOpenChat={openChat} />
          ) : route.section === 'customers' ? (
            <Navigator onOpen={setOpenId} onImport={() => setImportOpen(true)} initialStatus={route.status ?? null} />
          ) : route.section === 'team' ? (
            <TeamHub tab={route.tab ?? 'chat'} onOpen={setOpenId} onDropIdea={() => setIdeaForm({})} />
          ) : route.section === 'insights' ? (
            <AnalyticsPage onOpen={setOpenId} />
          ) : route.staffId ? (
            <StaffProfile staffId={route.staffId} onOpen={setOpenId} />
          ) : (
            <ActivityPage onOpen={setOpenId} />
          )}
          {chat && <ChatDrawer key={chat.n} onClose={closeChat} initialThread={chat.thread} />}
          {open && <DetailPanel key={open.id} customerId={open.id} task={open.task} onClose={closePanel} onSuggestIdea={(id) => setIdeaForm({ customerId: id })} />}
          {importOpen && <ImportWizard onClose={() => setImportOpen(false)} onImported={(message, importId) => setToast({ message, importId })} />}
          {toast && <Toast message={toast.message} importId={toast.importId} onClose={closeToast} />}
          {ideaForm && <IdeaForm key={ideaForm.customerId ?? 'none'} customerId={ideaForm.customerId} onClose={closeIdea} />}
        </main>
      </div>
    </div>
  )
}

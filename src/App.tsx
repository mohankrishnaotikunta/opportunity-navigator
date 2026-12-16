import { useCallback, useEffect, useState } from 'react'
import { Navigator } from './components/Navigator'
import { Header } from './components/Header'
import { DetailPanel } from './components/DetailPanel'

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
  const [openId, setOpenId] = useState<string | null>(null)
  const closePanel = useCallback(() => setOpenId(null), [])

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-2">Skip to content</a>
      <Header hash={hash} />
      <main id="main" className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {hash === '#/' || hash === '' ? <Navigator onOpen={setOpenId} /> : null}
        {openId && <DetailPanel customerId={openId} onClose={closePanel} />}
      </main>
    </div>
  )
}

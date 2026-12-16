import { useEffect } from 'react'

/** A short message at the bottom of the screen. */
export function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 10_000)
    return () => clearTimeout(t)
  }, [message, onClose])
  return (
    <div role="status" aria-live="polite" className="fixed bottom-20 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl md:bottom-6">
      <span>{message}</span>
      <button type="button" aria-label="Dismiss" onClick={onClose} className="rounded p-1 text-slate-300 hover:text-white">✕</button>
    </div>
  )
}

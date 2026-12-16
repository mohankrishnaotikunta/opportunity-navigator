import { useEffect } from 'react'
import { useStore } from '../lib/store'
import { btnSecondary } from './ui'

/** A short message at the bottom of the screen. For an import it carries "Undo import". */
export function Toast({ message, importId, onClose }: { message: string; importId?: string; onClose: () => void }) {
  const { undoableImport, undoImport, can } = useStore()
  useEffect(() => {
    const t = setTimeout(onClose, 12_000)
    return () => clearTimeout(t)
  }, [message, onClose])
  const canUndo = !!importId && undoableImport?.id === importId && can.importData
  return (
    <div role="status" aria-live="polite" className="fixed bottom-20 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl md:bottom-6">
      <span>{message}</span>
      {canUndo && <button type="button" className={`${btnSecondary} !py-1`} onClick={() => { undoImport(importId!); onClose() }}>Undo import</button>}
      <button type="button" aria-label="Dismiss" onClick={onClose} className="rounded p-1 text-slate-300 hover:text-white">✕</button>
    </div>
  )
}

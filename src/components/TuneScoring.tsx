import { useEffect } from 'react'
import { DEFAULT_WEIGHTS } from '../lib/constants'
import { DENIED_REASON } from '../lib/permissions'
import { useStore } from '../lib/store'
import type { Dimension } from '../lib/types'
import { btnPrimary, btnSecondary, Gate } from './ui'

const DIMS: { key: Dimension; label: string; hint: string }[] = [
  { key: 'urgency', label: 'Urgency', hint: 'How soon we must act' },
  { key: 'intent', label: 'Intent', hint: 'How much the customer is signalling interest' },
  { key: 'impact', label: 'Commercial impact', hint: 'How much is at stake' },
]

export function TuneScoringDialog({ onClose }: { onClose: () => void }) {
  const { weights, setWeights, can } = useStore()
  const total = weights.urgency + weights.intent + weights.impact

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" data-modal="true" aria-label="Tune scoring weights" className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
        <h3 className="text-sm font-semibold text-slate-900">Overall priority = weighted blend</h3>
        <p className="mt-1 text-xs text-slate-500">
          Weights are normalised, so they always add up to 100%. Rankings and priorities update instantly.
        </p>
        <div className="mt-3 space-y-3">
          {DIMS.map((d) => (
            <div key={d.key}>
              <div className="flex justify-between text-sm">
                <label htmlFor={`w-${d.key}`} className="font-medium text-slate-800">{d.label}</label>
                <span className="tabular-nums text-slate-600">{total ? Math.round((weights[d.key] / total) * 100) : 0}%</span>
              </div>
              <Gate allowed={can.editWeights} reason={DENIED_REASON.editWeights}>
                <input
                  id={`w-${d.key}`}
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={weights[d.key]}
                  onChange={(e) => setWeights({ ...weights, [d.key]: Number(e.target.value) })}
                  className="w-full accent-indigo-600"
                  aria-describedby={`w-${d.key}-hint`}
                />
              </Gate>
              <p id={`w-${d.key}-hint`} className="text-xs text-slate-500">{d.hint}</p>
            </div>
          ))}
        </div>
        {total === 0 && <p className="mt-2 text-xs text-red-700">All weights are zero, so every score is 0.</p>}
        <div className="mt-3 flex justify-end">
          <Gate allowed={can.editWeights} reason={DENIED_REASON.editWeights}>
            <button type="button" className={btnSecondary} onClick={() => setWeights({ ...DEFAULT_WEIGHTS })}>
              Reset to 40 / 30 / 30
            </button>
          </Gate>
        </div>
        <div className="mt-3 flex justify-end">
          <button type="button" className={btnPrimary} onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  )
}

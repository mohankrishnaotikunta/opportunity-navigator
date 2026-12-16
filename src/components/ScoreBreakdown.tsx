import { breakdown } from '../lib/analytics'
import type { Analysis } from '../lib/types'

const DIM_LABEL = { urgency: 'Urgency', intent: 'Intent', impact: 'Commercial impact' } as const
const SHADES = ['#4338ca', '#6366f1', '#818cf8', '#0891b2', '#0e7490', '#7c3aed']

/**
 * Stacked bar of rule contributions per score, with a tick at the portfolio average.
 * The segments are the same rules listed under "Why this customer, why now".
 */
export function ScoreBreakdown({ analysis, averages }: { analysis: Analysis; averages: { urgency: number; intent: number; impact: number } }) {
  return (
    <div className="space-y-4">
      {breakdown(analysis).map((d) => {
        const avg = averages[d.dimension]
        const diff = d.score - avg
        return (
          <div key={d.dimension}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold text-slate-800">{DIM_LABEL[d.dimension]}: {d.score}</span>
              <span className="text-xs text-slate-600">
                Portfolio average {avg} ·{' '}
                <span className="font-semibold">{diff === 0 ? 'at average' : `${Math.abs(diff)} ${diff > 0 ? 'above' : 'below'}`}</span>
              </span>
            </div>
            <div
              className="relative mt-1 h-6 w-full rounded bg-slate-100"
              role="img"
              aria-label={`${DIM_LABEL[d.dimension]} ${d.score} out of 100, portfolio average ${avg}. Made of: ${d.segments.map((s) => `${s.label} ${s.points}`).join(', ') || 'no rules'}.`}
            >
              <div className="flex h-full w-full overflow-hidden rounded">
                {d.segments.map((s, i) => (
                  <div key={s.id} title={`${s.label}: +${s.points}`} className="h-full border-r border-white last:border-r-0" style={{ width: `${s.widthPct}%`, background: SHADES[i % SHADES.length] }} />
                ))}
              </div>
              <div aria-hidden className="absolute -top-1 -bottom-1 w-0.5 bg-slate-900" style={{ left: `${avg}%` }} title={`Portfolio average ${avg}`} />
            </div>
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-600">
              {d.segments.length === 0 && <li>No rules fired.</li>}
              {d.segments.map((s, i) => (
                <li key={s.id} className="inline-flex items-center gap-1">
                  <span aria-hidden className="h-2 w-2 rounded-sm" style={{ background: SHADES[i % SHADES.length] }} />
                  +{s.points} {s.label}
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      <p className="text-xs text-slate-500">The dark tick marks the portfolio average. {breakdown(analysis).some((d) => d.total > 100) ? 'Bars are scaled down where the rules add up to more than 100 (the score is capped at 100).' : ''}</p>
    </div>
  )
}

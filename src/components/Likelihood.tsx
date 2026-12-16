import { LIKELIHOOD, LIKELIHOOD_DISCLAIMER } from '../lib/constants'
import type { Likelihood, LikelihoodLine, LikelihoodState } from '../lib/likelihood'

const CHIP: Record<LikelihoodState, string> = {
  High: 'bg-emerald-50 text-emerald-800 ring-emerald-300',
  Medium: 'bg-sky-50 text-sky-800 ring-sky-300',
  Low: 'bg-zinc-100 text-zinc-700 ring-zinc-300',
  Won: 'bg-emerald-700 text-white ring-emerald-700',
  Lost: 'bg-zinc-700 text-white ring-zinc-700',
  'N/A': 'bg-white text-slate-500 ring-slate-300 ring-dashed',
}
const GAUGE: Record<LikelihoodState, string> = {
  High: '#059669', Medium: '#0284c7', Low: '#71717a', Won: 'var(--color-emerald-700)', Lost: 'var(--color-zinc-700)', 'N/A': 'var(--color-slate-300)',
}

export const BandChip = ({ band }: { band: LikelihoodState }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${CHIP[band]}`}>{band}</span>
)

const shortTitle = (l: LikelihoodLine) => (l.kind === 'migrate' ? 'Migrate' : l.kind === 'upgrade' ? 'Upgrade' : 'Renew')

/** Small two-row indicator for the opportunity card. */
export function LikelihoodMini({ likelihood }: { likelihood: Likelihood }) {
  return (
    <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2" title={LIKELIHOOD_DISCLAIMER}>
      <div className="flex items-center justify-between text-xs font-medium text-slate-600">
        <span>Likelihood to act</span>
        <span>{likelihood.confidence.level} confidence</span>
      </div>
      <ul className="mt-1 space-y-1">
        {[likelihood.upgrade, likelihood.renew].map((l) => (
          <li key={l.kind} className="flex items-center justify-between text-sm">
            <span className="text-slate-700">{shortTitle(l)}</span>
            <span><span className="sr-only">{l.title}: </span><BandChip band={l.band} /></span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Gauge({ line }: { line: LikelihoodLine }) {
  const color = GAUGE[line.band]
  const pct = line.applicable || line.band === 'Won' || line.band === 'Lost' ? line.score : 0
  return (
    <div
      role="meter"
      aria-label={`${line.title}: ${line.band}, internal score ${line.score} out of 100`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={line.score}
      className="relative mt-2 h-3 w-full rounded-full bg-slate-100"
    >
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      {[LIKELIHOOD.mediumMin, LIKELIHOOD.highMin].map((t) => (
        <span key={t} aria-hidden className="absolute -bottom-1 -top-1 w-px bg-slate-400" style={{ left: `${t}%` }} />
      ))}
    </div>
  )
}

function Line({ line }: { line: LikelihoodLine }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-900">{line.title}</h4>
        <span className="flex items-center gap-2">
          <BandChip band={line.band} />
          {line.applicable && <span className="text-xs tabular-nums text-slate-500">internal score {line.score}/100</span>}
        </span>
      </div>
      <Gauge line={line} />
      {line.applicable && <p className="mt-1 flex justify-between text-[10px] text-slate-400"><span>Low</span><span>Medium from {LIKELIHOOD.mediumMin}</span><span>High from {LIKELIHOOD.highMin}</span></p>}
      <ul className="mt-2 space-y-1">
        {line.drivers.map((d) => (
          <li key={d.id} className="flex gap-2 text-sm">
            <span className={`w-10 shrink-0 text-right font-semibold tabular-nums ${d.points > 0 ? 'text-emerald-700' : d.points < 0 ? 'text-red-700' : 'text-slate-400'}`}>
              {d.points > 0 ? `+${d.points}` : d.points < 0 ? `${d.points}` : '·'}
            </span>
            <span className="text-slate-800">
              {d.label}
              {d.kind === 'feedback' && <span className="ml-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">Staff action</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The "Likelihood to act" section of the detail panel. */
export function LikelihoodPanel({ likelihood }: { likelihood: Likelihood }) {
  const c = likelihood.confidence
  return (
    <div className="space-y-3">
      <p className="text-xs font-medium text-amber-800">{LIKELIHOOD_DISCLAIMER}.</p>
      <p className="text-sm text-slate-800">
        <span className="font-semibold">Confidence: {c.level}.</span> <span className="text-slate-600">{c.reasons.join(' ')}</span>
      </p>
      <Line line={likelihood.upgrade} />
      <Line line={likelihood.renew} />
      <p className="text-xs text-slate-500">
        Starts from a baseline of {LIKELIHOOD.baseline}, then adds or subtracts points for each signal. Logging actions (a demo, a quote, repeated no-answers, Won, Not interested) adjusts the estimate.
      </p>
    </div>
  )
}

import type { ReactNode } from 'react'
import { assessDrift, DRIFT_STYLE, projectedNext, versionPosition } from '../lib/drift'
import type { Analysis, SignalType } from '../lib/types'
import { BoxIcon, CalendarIcon, ChatIcon, CompassIcon, FlagIcon, HelpIcon, LayersIcon, ShieldIcon, SilentIcon, TrendIcon } from './icons'

/** Healthy, Cooling or Drifting. The glyph and the word carry the meaning, so colour is never the only clue. */
export function DriftChip({ analysis, mini = false }: { analysis: Analysis; mini?: boolean }) {
  const d = assessDrift(analysis)
  const s = DRIFT_STYLE[d.state]
  return (
    <span title={d.reason} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full font-semibold ring-1 ring-inset ${s.chip} ${mini ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-sm'}`}>
      <span aria-hidden>{s.glyph}</span>
      {d.state}
      <span className="sr-only">. {d.reason}</span>
    </span>
  )
}

type Tone = 'good' | 'warn' | 'bad' | 'info' | 'teal' | 'muted' | 'now' | 'ghost'
const TONE: Record<Tone, string> = {
  good: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  warn: 'border-amber-300 bg-amber-50 text-amber-900',
  bad: 'border-red-300 bg-red-50 text-red-900',
  info: 'border-sky-300 bg-sky-50 text-sky-900',
  teal: 'border-teal-300 bg-teal-50 text-teal-900',
  muted: 'border-slate-300 bg-slate-100 text-slate-800',
  now: 'border-indigo-600 bg-indigo-600 text-white ring-4 ring-indigo-200',
  ghost: 'border-dashed border-slate-400 bg-transparent text-slate-800',
}

const SIGNAL: Record<SignalType, { tone: Tone; icon: ReactNode; word: string }> = {
  Intent: { tone: 'good', icon: <TrendIcon size={16} />, word: 'Buying interest' },
  'Support need': { tone: 'warn', icon: <HelpIcon size={16} />, word: 'Support need' },
  Deadline: { tone: 'info', icon: <CalendarIcon size={16} />, word: 'Deadline' },
  Engagement: { tone: 'teal', icon: <ChatIcon size={16} />, word: 'Engagement' },
  Silent: { tone: 'muted', icon: <SilentIcon size={16} />, word: 'Silent' },
}

function Node({ stage, value, tag, tone, icon }: { stage: string; value: string; tag?: string; tone: Tone; icon: ReactNode }) {
  return (
    <li className={`min-w-0 flex-1 rounded-lg border px-2.5 py-2 text-xs ${TONE[tone]}`}>
      <p className="flex items-center gap-1 font-semibold uppercase tracking-wide opacity-90">
        <span aria-hidden>{icon}</span>
        {stage}
        {tag && <span className="ml-auto rounded bg-black/10 px-1 py-px text-[10px] normal-case tracking-normal">{tag}</span>}
      </p>
      <p className="mt-0.5 break-words text-sm font-semibold leading-snug">{value}</p>
    </li>
  )
}

const Link = ({ dashed = false }: { dashed?: boolean }) => (
  <li aria-hidden className="flex shrink-0 items-center justify-center md:w-4">
    <span className={`block ${dashed ? 'border-dashed' : ''} h-3 w-0 border-l-2 border-slate-400 md:h-0 md:w-full md:border-l-0 md:border-t-2`} />
  </li>
)

/**
 * Where this customer has been and where they are heading, as ordered stages. The brief has no dates,
 * so the stages are not placed on a time axis. Left to right on wide screens, top to bottom on phones.
 */
export function JourneyTimeline({ analysis: a }: { analysis: Analysis }) {
  const c = a.customer
  const sig = SIGNAL[a.signalType]
  const d = assessDrift(a)
  const vTone: Tone = a.versionStatus === 'Current' ? 'good' : a.versionStatus === 'Behind' ? 'warn' : 'bad'
  return (
    <section aria-labelledby="journey-h" className="rounded-xl border border-slate-200 bg-white p-3">
      <h3 id="journey-h" className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">Customer journey</h3>
      <ol className="flex flex-col gap-0 md:flex-row md:items-stretch md:gap-0">
        <Node stage="Owns" value={`${c.product} ${c.version}`} tone="muted" icon={<BoxIcon size={16} />} />
        <Link />
        <Node stage="Version" value={versionPosition(a)} tone={vTone} icon={<LayersIcon size={16} />} />
        <Link />
        <Node stage="Maintenance" value={a.maintenanceGap ? 'Lapsed' : 'Active'} tone={a.maintenanceGap ? 'bad' : 'good'} icon={<ShieldIcon size={16} />} />
        <Link />
        <Node stage="Latest activity" value={c.recentActivity || 'No recent activity'} tag={sig.word} tone={sig.tone} icon={sig.icon} />
        <Link />
        <Node stage="Today" value="You are here" tone="now" icon={<FlagIcon size={16} />} />
        <Link dashed />
        <Node stage="Projected" value={projectedNext(a)} tone="ghost" icon={<CompassIcon size={16} />} />
        <li className="mt-2 flex shrink-0 flex-wrap items-center gap-2 md:ml-3 md:mt-0 md:w-44 md:flex-col md:items-start md:justify-center md:gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">Drift</span>
          <DriftChip analysis={a} />
          <span className="text-xs leading-snug text-slate-700">{d.reason.slice(d.state.length + 2)}</span>
        </li>
      </ol>
    </section>
  )
}

import type { ReactNode } from 'react'
import type { EngagementStatus, OpportunityType, Priority, Staff } from '../lib/types'

export const PRIORITY_STYLE: Record<Priority, string> = {
  High: 'bg-red-50 text-red-700 ring-red-200',
  Medium: 'bg-amber-50 text-amber-800 ring-amber-200',
  Low: 'bg-slate-100 text-slate-600 ring-slate-200',
}
export const PRIORITY_COLOR: Record<Priority, string> = { High: '#dc2626', Medium: '#d97706', Low: '#64748b' }

const TYPE_STYLE: Record<OpportunityType, string> = {
  'Upgrade Lead': 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  Renewal: 'bg-sky-50 text-sky-700 ring-sky-200',
  'Support-to-Sale': 'bg-teal-50 text-teal-700 ring-teal-200',
  'Cross-sell': 'bg-violet-50 text-violet-700 ring-violet-200',
  'Win-back': 'bg-pink-50 text-pink-700 ring-pink-200',
  'Migrate off EOL': 'bg-cyan-50 text-cyan-800 ring-cyan-200',
  Nurture: 'bg-zinc-100 text-zinc-600 ring-zinc-200',
}

export const STATUS_COLOR: Record<EngagementStatus, string> = {
  'To approach': '#4f46e5',
  Approached: '#a5b4fc',
  'Follow-up due': '#0891b2',
  Delayed: '#be123c',
  Escalated: '#7c3aed',
  'Closed / Won': '#059669',
}
export const STATUSES = Object.keys(STATUS_COLOR) as EngagementStatus[]

const pill = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap'

export const PriorityBadge = ({ priority, score }: { priority: Priority; score?: number }) => (
  <span className={`${pill} ${PRIORITY_STYLE[priority]}`}>
    {priority}
    {score !== undefined && <span className="font-normal opacity-75">{score}</span>}
  </span>
)

export const TypeBadge = ({ type }: { type: OpportunityType }) => (
  <span className={`${pill} ${TYPE_STYLE[type]}`}>{type}</span>
)

export const StatusChip = ({ status }: { status: EngagementStatus }) => (
  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
    <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[status] }} />
    {status}
  </span>
)

export const Avatar = ({ staff, size = 24 }: { staff: Staff; size?: number }) => (
  <span
    aria-hidden
    className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
    style={{ background: staff.color, width: size, height: size, fontSize: size * 0.4 }}
  >
    {staff.initials}
  </span>
)

export const ScoreBar = ({ label, value, compact }: { label: string; value: number; compact?: boolean }) => (
  <div>
    <div className="flex items-baseline justify-between text-xs">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold tabular-nums text-slate-800">{value}</span>
    </div>
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className={`mt-1 w-full overflow-hidden rounded-full bg-slate-100 ${compact ? 'h-1.5' : 'h-2.5'}`}
    >
      <div className="h-full rounded-full bg-indigo-600" style={{ width: `${value}%` }} />
    </div>
  </div>
)

/** Wraps a control: when not allowed it is disabled and a tooltip explains why. */
export function Gate({ allowed, reason, children }: { allowed: boolean; reason: string; children: ReactNode }) {
  if (allowed) return <>{children}</>
  return (
    <span title={reason} tabIndex={0} role="group" className="inline-flex cursor-not-allowed" aria-label={`Unavailable: ${reason}`}>
      <span className="pointer-events-none inline-flex opacity-50" inert>
        {children}
      </span>
    </span>
  )
}

export const LiveDot = () => (
  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700" title="Updates instantly when anyone logs an action">
    <span aria-hidden className="live-dot h-2 w-2 rounded-full bg-emerald-500" />
    Live
  </span>
)

export const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50'
export const btnSecondary =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50'
export const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500'

import { PRODUCT_CATALOG } from './constants'
import type { Analysis } from './types'

export type DriftState = 'Healthy' | 'Cooling' | 'Drifting'

export interface Drift {
  state: DriftState
  /** One line, for example "Drifting: no activity, no maintenance, 2 versions behind". */
  reason: string
  /** Higher means more drift. */
  risk: number
}

const COOLING_FROM = 2
const DRIFTING_FROM = 5

/** Points of drift risk for what the customer last did. */
const ACTIVITY_RISK: Record<Analysis['signalType'], number> = { Silent: 2, 'Support need': 1, Deadline: 0, Intent: 0, Engagement: 0 }

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Where the customer sits against the latest version, in words. */
export function versionPosition(a: Analysis): string {
  const c = a.customer
  switch (a.versionStatus) {
    case 'End-of-life': return 'End-of-life'
    case 'Current': return 'Current'
    case 'Major-behind': return `${plural(a.versionsBehind, 'major version')} behind`
    default:
      return c.product === 'TOP Server' ? `${plural(a.versionsBehind, 'major version')} behind` : `${plural(a.versionsBehind, 'minor version')} behind`
  }
}

/**
 * Is the account healthy, cooling or drifting? Only three facts from the data count: maintenance,
 * version position and the last activity. No dates are needed or invented.
 *   maintenance lapsed: 2 · version behind: 1, two or more behind or end-of-life: 2 · silent: 2, open support request: 1
 * Total 0 to 1 is Healthy, 2 to 4 Cooling, 5 or more Drifting.
 */
export function assessDrift(a: Analysis): Drift {
  const version = a.versionStatus === 'Current' ? 0 : a.versionStatus === 'Behind' ? 1 : 2
  const risk = (a.maintenanceGap ? 2 : 0) + version + ACTIVITY_RISK[a.signalType]
  const state: DriftState = risk >= DRIFTING_FROM ? 'Drifting' : risk >= COOLING_FROM ? 'Cooling' : 'Healthy'

  const activity =
    a.signalType === 'Silent' ? 'no activity'
    : a.signalType === 'Support need' ? 'open support request'
    : a.signalType === 'Intent' ? 'recent buying interest'
    : a.signalType === 'Deadline' ? 'renewal coming up'
    : 'recent engagement'
  const bad: string[] = []
  const good: string[] = []
  ;(a.signalType === 'Silent' || a.signalType === 'Support need' ? bad : good).push(activity)
  ;(a.maintenanceGap ? bad : good).push(a.maintenanceGap ? 'no maintenance' : 'maintenance active')
  ;(version > 0 ? bad : good).push(a.versionStatus === 'End-of-life' ? 'end-of-life product' : version > 0 ? versionPosition(a) : 'current version')
  const parts = state === 'Healthy' ? good : bad.length ? bad : good
  return { state, risk, reason: `${state}: ${parts.join(', ')}` }
}

export const DRIFT_STYLE: Record<DriftState, { chip: string; glyph: string }> = {
  Healthy: { chip: 'bg-emerald-50 text-emerald-800 ring-emerald-200', glyph: '●' },
  Cooling: { chip: 'bg-amber-50 text-amber-800 ring-amber-200', glyph: '◐' },
  Drifting: { chip: 'bg-red-50 text-red-700 ring-red-200', glyph: '▼' },
}

/** The likely next step, taken from the opportunity type the scoring already assigns. Never a date. */
export function projectedNext(a: Analysis): string {
  switch (a.opportunityType) {
    case 'Upgrade Lead': return 'Likely to upgrade'
    case 'Renewal': return `Renewal decision in ${a.parsed.daysUntilRenewal} days`
    case 'Support-to-Sale': return 'Likely to buy after the support issue'
    case 'Cross-sell': return 'Cross-sell opportunity'
    case 'Win-back': return 'Risk of churn if no contact'
    case 'Migrate off EOL': return `Migration needed (${PRODUCT_CATALOG[a.customer.product].endOfLife ? 'end-of-life' : 'old version'})`
    default: return 'Stay warm, no action needed'
  }
}

/** Customers with the state, worst first. */
export const driftCounts = (list: Analysis[]) => {
  const c: Record<DriftState, number> = { Healthy: 0, Cooling: 0, Drifting: 0 }
  for (const a of list) c[assessDrift(a).state]++
  return c
}

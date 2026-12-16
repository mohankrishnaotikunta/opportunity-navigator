import { LIKELIHOOD, QUADRANT_SPLIT } from './constants'
import { differentApproach, type Likelihood, type LikelihoodState } from './likelihood'
import { isTouch } from './status'
import type {
  Analysis,
  Assignment,
  EngagementStatus,
  Escalation,
  HistoryEntry,
  OpportunityType,
  Product,
  SignalType,
  Staff,
  VersionStatus,
} from './types'

const DAY = 86_400_000
export const PRODUCTS: Product[] = ['TOP Server', 'OPC Router', 'OPC Data Logger']
export const VERSION_STATUSES: VersionStatus[] = ['Current', 'Behind', 'Major-behind', 'End-of-life']
export const SIGNAL_TYPES: SignalType[] = ['Intent', 'Support need', 'Deadline', 'Engagement', 'Silent']

/** The minimum a row needs for analytics (the store's Row satisfies it). */
export interface AnalyticsRow {
  analysis: Analysis
  status: EngagementStatus
  history: HistoryEntry[]
}

const sumLicenses = (a: Analysis[]) => a.reduce((s, x) => s + x.customer.licenses, 0)
export const pct = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 100))
const isOpen = (r: AnalyticsRow) => r.status !== 'Closed / Won'

// ---------- coverage and version health ----------
export function maintenanceCoverage(analyses: Analysis[]) {
  const byProduct = PRODUCTS.map((product) => {
    const mine = analyses.filter((a) => a.customer.product === product)
    return {
      product,
      covered: sumLicenses(mine.filter((a) => !a.maintenanceGap)),
      uncovered: sumLicenses(mine.filter((a) => a.maintenanceGap)),
    }
  })
  const covered = byProduct.reduce((s, p) => s + p.covered, 0)
  const uncovered = byProduct.reduce((s, p) => s + p.uncovered, 0)
  return { byProduct, covered, uncovered, total: covered + uncovered }
}

export function versionHealth(analyses: Analysis[]) {
  const byProduct = PRODUCTS.map((product) => {
    const row = { product, Current: 0, Behind: 0, 'Major-behind': 0, 'End-of-life': 0 } as Record<string, number | string>
    for (const a of analyses.filter((x) => x.customer.product === product))
      row[a.versionStatus] = (row[a.versionStatus] as number) + a.customer.licenses
    return row as { product: Product } & Record<VersionStatus, number>
  })
  const totals = Object.fromEntries(VERSION_STATUSES.map((v) => [v, byProduct.reduce((s, p) => s + p[v], 0)])) as Record<VersionStatus, number>
  return { byProduct, totals }
}

// ---------- stake, signals, quadrants ----------
/** Licenses on open (not closed or won) customers, grouped by opportunity type, largest first. Licenses are the proxy for revenue. */
export function stakeByType(rows: AnalyticsRow[]) {
  const map = new Map<OpportunityType, { licenses: number; customers: number }>()
  for (const r of rows.filter(isOpen)) {
    const cur = map.get(r.analysis.opportunityType) ?? { licenses: 0, customers: 0 }
    cur.licenses += r.analysis.customer.licenses
    cur.customers += 1
    map.set(r.analysis.opportunityType, cur)
  }
  return [...map.entries()].map(([type, v]) => ({ type, ...v })).sort((a, b) => b.licenses - a.licenses)
}

export const signalMix = (analyses: Analysis[]) =>
  SIGNAL_TYPES.map((signal) => ({ signal, count: analyses.filter((a) => a.signalType === signal).length }))

export type Quadrant = 'Act now' | 'Protect' | 'Nurture' | 'Monitor'

/** High intent and high impact: Act now. Low intent, high impact: Protect. High intent, low impact: Nurture. Neither: Monitor. */
export function quadrantOf(intent: number, impact: number): Quadrant {
  const hiIntent = intent >= QUADRANT_SPLIT
  const hiImpact = impact >= QUADRANT_SPLIT
  if (hiIntent && hiImpact) return 'Act now'
  if (!hiIntent && hiImpact) return 'Protect'
  if (hiIntent && !hiImpact) return 'Nurture'
  return 'Monitor'
}

// ---------- funnel ----------
/**
 * Funnel built from logged actions. A customer reaches a stage when the history shows it:
 * Approached (any outreach), Quote opened (quote opened or sent), Won (a Won action).
 * Delayed and Escalated are the customers currently in those states.
 */
export function funnel(rows: AnalyticsRow[]) {
  const approached = rows.filter((r) => r.history.some(isTouch))
  const quoted = rows.filter((r) => r.history.some((h) => h.type === 'Quote opened' || h.type === 'Quote sent'))
  const won = rows.filter((r) => r.history.some((h) => h.type === 'Won'))
  return {
    stages: [
      { label: 'To approach', count: rows.length },
      { label: 'Approached', count: approached.length },
      { label: 'Quote opened', count: quoted.length },
      { label: 'Won', count: won.length },
    ],
    delayed: rows.filter((r) => r.status === 'Delayed').length,
    escalated: rows.filter((r) => r.status === 'Escalated').length,
  }
}

// ---------- team ----------
export function avgDaysToFirstTouch(staffId: string, assignments: Record<string, Assignment>, history: HistoryEntry[]): number | null {
  const days: number[] = []
  for (const [customerId, asg] of Object.entries(assignments)) {
    if (asg.repId !== staffId) continue
    const start = new Date(asg.assignedAt).getTime()
    const first = history
      .filter((h) => h.customerId === customerId && isTouch(h) && new Date(h.at).getTime() >= start)
      .map((h) => new Date(h.at).getTime())
      .sort((a, b) => a - b)[0]
    if (first !== undefined) days.push((first - start) / DAY)
  }
  return days.length ? days.reduce((a, b) => a + b, 0) / days.length : null
}

export function teamPerformance(input: {
  staff: Staff[]
  history: HistoryEntry[]
  assignments: Record<string, Assignment>
  escalations: Escalation[]
  statuses: Record<string, EngagementStatus>
}) {
  const { staff, history, assignments, escalations, statuses } = input
  return staff
    .filter((s) => s.role !== 'Read-only (Exec)')
    .map((s) => ({
      staff: s,
      actions: history.filter((h) => h.staffId === s.id && isTouch(h)).length,
      avgDaysToFirstTouch: avgDaysToFirstTouch(s.id, assignments, history),
      delayed: Object.entries(assignments).filter(([id, a]) => a.repId === s.id && statuses[id] === 'Delayed').length,
      escalationsRaised: escalations.filter((e) => e.raisedBy === s.id).length,
    }))
}

// ---------- score breakdown ----------
export function portfolioAverages(analyses: Analysis[]) {
  const avg = (f: (a: Analysis) => number) => (analyses.length ? Math.round(analyses.reduce((s, a) => s + f(a), 0) / analyses.length) : 0)
  return {
    urgency: avg((a) => a.scores.urgency),
    intent: avg((a) => a.scores.intent),
    impact: avg((a) => a.scores.impact),
    overall: avg((a) => a.scores.overall),
  }
}

/** Rule contributions per dimension as bar segments on a 0 to 100 scale (scaled down if the raw sum is capped). */
export function breakdown(a: Analysis) {
  return (['urgency', 'intent', 'impact'] as const).map((dimension) => {
    const hits = a.hits.filter((h) => h.dimension === dimension)
    const total = hits.reduce((s, h) => s + h.points, 0)
    const scale = total > 100 ? 100 / total : 1
    return {
      dimension,
      score: a.scores[dimension],
      total,
      segments: hits.map((h) => ({ id: h.id, label: h.label, points: h.points, widthPct: h.points * scale })),
    }
  })
}

// ---------- insights ----------
/** Plain-English findings, generated from the numbers. Nothing here is a fixed sentence with a fixed number. */
export function generateInsights(rows: AnalyticsRow[]): string[] {
  const analyses = rows.map((r) => r.analysis)
  const total = sumLicenses(analyses)
  if (total === 0) return []
  const out: string[] = []

  const cov = maintenanceCoverage(analyses)
  out.push(`${pct(cov.uncovered, total)}% of licenses (${cov.uncovered} of ${total}) have no active maintenance, so that revenue is not being captured.`)

  const silent = analyses.filter((a) => a.signalType === 'Silent').sort((a, b) => b.customer.licenses - a.customer.licenses)[0]
  if (silent)
    out.push(`${silent.customer.name} is the largest silent account: ${silent.customer.licenses} licenses, ${pct(silent.customer.licenses, total)}% of all licenses, with no recent activity.`)

  const top = stakeByType(rows)[0]
  const openTotal = sumLicenses(rows.filter(isOpen).map((r) => r.analysis))
  if (top)
    out.push(`${top.type} holds the most licenses at stake: ${top.licenses} (${pct(top.licenses, openTotal)}% of open licenses) across ${top.customers} customer${top.customers === 1 ? '' : 's'}.`)

  const timely = analyses.filter((a) => a.timeSensitive)
  if (timely.length)
    out.push(`${timely.length} customer${timely.length === 1 ? ' has' : 's have'} a time-sensitive trigger, covering ${sumLicenses(timely)} licenses (${pct(sumLicenses(timely), total)}%).`)

  const eol = analyses.filter((a) => a.versionStatus === 'End-of-life')
  if (eol.length) out.push(`${sumLicenses(eol)} licenses (${pct(sumLicenses(eol), total)}%) run on an end-of-life product and need a migration path.`)

  const outdated = analyses.filter((a) => a.versionStatus !== 'Current')
  out.push(`${outdated.length} of ${analyses.length} customers are not on the latest version, holding ${sumLicenses(outdated)} licenses.`)

  const delayed = rows.filter((r) => r.status === 'Delayed').length
  if (delayed) out.push(`${delayed} account${delayed === 1 ? ' is' : 's are'} delayed and need${delayed === 1 ? 's' : ''} attention.`)
  const escalated = rows.filter((r) => r.status === 'Escalated').length
  if (escalated) out.push(`${escalated} account${escalated === 1 ? ' is' : 's are'} currently escalated to the team lead.`)
  return out
}

// ---------- likelihood ----------
export const LIKELIHOOD_STATES: LikelihoodState[] = ['High', 'Medium', 'Low', 'Won', 'Lost', 'N/A']

export interface LikelihoodRow extends AnalyticsRow {
  likelihood: Likelihood
}

/** Customers per likelihood band, for each of the two likelihoods. */
export function likelihoodBands(rows: LikelihoodRow[]) {
  return LIKELIHOOD_STATES.map((band) => ({
    band,
    upgrade: rows.filter((r) => r.likelihood.upgrade.band === band).length,
    renew: rows.filter((r) => r.likelihood.renew.band === band).length,
  }))
}

/**
 * Accounts that matter (High priority, or a commercial impact score at or above the threshold)
 * but are unlikely to act on their own, largest first. They need a different approach.
 */
export function highValueLowLikelihood(rows: LikelihoodRow[]) {
  return rows
    .filter((r) => r.likelihood.best.band === 'Low' && (r.analysis.priority === 'High' || r.analysis.scores.impact >= LIKELIHOOD.valuableImpactMin))
    .sort((a, b) => b.analysis.customer.licenses - a.analysis.customer.licenses)
    .map((r) => ({ row: r, approach: differentApproach(r.analysis, r.likelihood) }))
}

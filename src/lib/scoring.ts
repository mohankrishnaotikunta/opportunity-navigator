import {
  DEFAULT_WEIGHTS,
  FRESH_SIGNAL_DAYS,
  POINTS,
  PRIORITY_HIGH_MIN,
  PRIORITY_MEDIUM_MIN,
  PRODUCT_CATALOG,
  RENEWAL_WINDOW_DAYS,
  SIZE_LARGE_MIN,
  SIZE_MEDIUM_MIN,
} from './constants'
import { parseActivity, parseVersion } from './parse'
import type {
  AccountSize,
  Analysis,
  Customer,
  OpportunityType,
  ParsedActivity,
  Priority,
  RuleHit,
  Scores,
  SignalType,
  VersionStatus,
  Weights,
} from './types'

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)))

// ---------- derived fields ----------

export function getVersionStatus(c: Customer): { status: VersionStatus; behind: number } {
  const cat = PRODUCT_CATALOG[c.product]
  if (cat.endOfLife) return { status: 'End-of-life', behind: 0 }
  const v = parseVersion(c.version)
  if (!v || cat.latestMajor === undefined) return { status: 'Current', behind: 0 }
  const majorsBehind = cat.latestMajor - v.major
  if (majorsBehind >= 2) return { status: 'Major-behind', behind: majorsBehind }
  if (majorsBehind === 1) return { status: 'Behind', behind: 1 }
  if (majorsBehind <= 0) {
    const minorsBehind = (cat.latestMinor ?? 0) - v.minor
    if (majorsBehind === 0 && minorsBehind > 0) return { status: 'Behind', behind: minorsBehind }
  }
  return { status: 'Current', behind: 0 }
}

export const hasMaintenanceGap = (c: Customer) => c.maintenance === 'Inactive'

export function getSignalType(p: ParsedActivity): SignalType {
  switch (p.kind) {
    case 'upgrade-page':
    case 'trial-download':
      return 'Intent'
    case 'support-request':
      return 'Support need'
    case 'renewal-due':
      return 'Deadline'
    case 'docs-download':
      return 'Engagement'
    default:
      return 'Silent'
  }
}

export function getAccountSize(licenses: number): AccountSize {
  if (licenses >= SIZE_LARGE_MIN) return 'Large'
  if (licenses >= SIZE_MEDIUM_MIN) return 'Medium'
  return 'Small'
}

export function priorityFromScore(overall: number): Priority {
  if (overall >= PRIORITY_HIGH_MIN) return 'High'
  if (overall >= PRIORITY_MEDIUM_MIN) return 'Medium'
  return 'Low'
}

/** Blend the three scores. Weights are normalised, so sliders need not sum to 100. */
export function blend(s: Omit<Scores, 'overall'>, w: Weights): number {
  const total = w.urgency + w.intent + w.impact
  if (total <= 0) return 0
  return clamp((s.urgency * w.urgency + s.intent * w.intent + s.impact * w.impact) / total)
}

// ---------- rule engine ----------

function ruleHits(
  c: Customer,
  p: ParsedActivity,
  vs: { status: VersionStatus; behind: number },
  gap: boolean,
  size: AccountSize,
): RuleHit[] {
  const hits: RuleHit[] = []
  const add = (h: RuleHit) => hits.push(h)
  const fresh = p.ageDays !== null && p.ageDays <= FRESH_SIGNAL_DAYS
  const renewalSoon = p.daysUntilRenewal !== null && p.daysUntilRenewal <= RENEWAL_WINDOW_DAYS
  const U = POINTS.urgency
  const I = POINTS.intent
  const M = POINTS.impact

  // --- urgency ---
  if (renewalSoon)
    add({ id: 'renewal-deadline', dimension: 'urgency', points: U.renewalDeadline, label: `Renewal due in ${p.daysUntilRenewal} days`, detail: 'A hard deadline: the conversation has to happen before it passes.' })
  if (p.kind === 'support-request')
    add({ id: 'support-request', dimension: 'urgency', points: U.supportRequest, label: 'Open support request', detail: 'The customer is asking for help right now.' })
  if ((p.kind === 'upgrade-page' || p.kind === 'trial-download') && fresh)
    add({ id: 'fresh-intent', dimension: 'urgency', points: U.freshIntent, label: 'Very fresh intent signal', detail: `The ${p.kind === 'upgrade-page' ? 'upgrade page visit' : 'trial download'} happened ${p.ageDays === 1 ? 'yesterday' : 'within the last two days'}, so interest is at its peak.` })
  else if (p.kind === 'trial-download')
    add({ id: 'recent-intent', dimension: 'urgency', points: U.undatedIntent, label: 'Recent trial download (age not given)', detail: 'A trial is a live evaluation, but the data does not say how recent it is, so it scores below a dated signal.' })
  if (vs.status === 'End-of-life')
    add({ id: 'eol', dimension: 'urgency', points: U.endOfLife, label: 'Product is end-of-life', detail: 'No future releases, so the customer needs a migration path.' })
  if (p.kind === 'none' && gap)
    add({ id: 'silent-slipping', dimension: 'urgency', points: U.silentSlipping, label: 'Silent and unprotected', detail: 'No activity and no maintenance: the account is slipping away unnoticed.' })

  // --- intent ---
  if (p.kind === 'upgrade-page') {
    add({ id: 'intent-upgrade', dimension: 'intent', points: I.upgradePage, label: 'Visited the upgrade page', detail: 'Strongest buying signal in the data set.' })
    if (fresh) add({ id: 'intent-fresh', dimension: 'intent', points: I.freshBonus, label: 'Signal is fresh', detail: 'Seen in the last two days.' })
  }
  if (p.kind === 'trial-download')
    add({ id: 'intent-trial', dimension: 'intent', points: I.trialDownload, label: 'Downloaded a trial', detail: 'Hands-on evaluation of another product, a strong cross-sell signal.' })
  if (p.kind === 'support-request')
    add({ id: 'intent-support', dimension: 'intent', points: I.supportRequest, label: 'Asked for technical help', detail: 'A pain signal: they are engaged, and a fix can lead to an upgrade or maintenance sale.' })
  if (p.kind === 'renewal-due')
    add({ id: 'intent-renewal', dimension: 'intent', points: I.renewalWindow, label: 'Renewal window open', detail: 'A natural buying moment where the customer expects to hear from us.' })
  if (p.kind === 'docs-download')
    add({ id: 'intent-docs', dimension: 'intent', points: I.docsDownload, label: 'Downloaded documentation', detail: 'Light engagement: useful, but not a buying signal on its own.' })

  // --- impact ---
  const licPts = Math.min(M.licensesCap, Math.round(c.licenses * M.licensesPerSeat))
  add({ id: 'licenses', dimension: 'impact', points: licPts, label: `${c.licenses} licenses`, detail: `Account footprint (${M.licensesPerSeat} pts per license, capped at ${M.licensesCap}).` })
  if (gap)
    add({ id: 'maintenance-gap', dimension: 'impact', points: M.maintenanceGap, label: 'No active maintenance', detail: `${c.licenses} licenses are running without maintenance revenue.` })
  if (vs.status === 'Major-behind')
    add({ id: 'major-behind', dimension: 'impact', points: M.majorBehind, label: `${vs.behind} major versions behind`, detail: 'A big upgrade gap means a larger upgrade deal.' })
  if (vs.status === 'Behind')
    add({ id: 'behind', dimension: 'impact', points: M.behind, label: 'Behind the latest version', detail: 'Room for an upgrade.' })
  if (vs.status === 'End-of-life')
    add({ id: 'eol-impact', dimension: 'impact', points: M.endOfLife, label: 'Must migrate off end-of-life', detail: 'The installed base has to move to a supported product.' })
  if (size === 'Large')
    add({ id: 'large', dimension: 'impact', points: M.largeAccount, label: 'Large account', detail: `${SIZE_LARGE_MIN}+ licenses.` })
  if (size === 'Medium')
    add({ id: 'medium', dimension: 'impact', points: M.mediumAccount, label: 'Medium account', detail: `${SIZE_MEDIUM_MIN}-${SIZE_LARGE_MIN - 1} licenses.` })
  if (renewalSoon)
    add({ id: 'renewal-revenue', dimension: 'impact', points: M.renewalRevenue, label: 'Renewal revenue at risk', detail: 'Existing maintenance revenue is lost if the renewal slips.' })

  return hits
}

export function classifyOpportunity(
  p: ParsedActivity,
  vs: { status: VersionStatus },
  gap: boolean,
): OpportunityType {
  if (p.daysUntilRenewal !== null && p.daysUntilRenewal <= RENEWAL_WINDOW_DAYS) return 'Renewal'
  if (p.kind === 'support-request' && gap) return 'Support-to-Sale'
  if (p.kind === 'upgrade-page' && vs.status !== 'Current') return 'Upgrade Lead'
  if (vs.status === 'End-of-life') return 'Migrate off EOL'
  if (p.kind === 'trial-download') return 'Cross-sell'
  if (p.kind === 'none' && gap) return 'Win-back'
  return 'Nurture'
}

export function analyzeCustomer(c: Customer, weights: Weights = DEFAULT_WEIGHTS): Analysis {
  const parsed = parseActivity(c.recentActivity)
  const vs = getVersionStatus(c)
  const gap = hasMaintenanceGap(c)
  const size = getAccountSize(c.licenses)
  const hits = ruleHits(c, parsed, vs, gap, size)
  const sum = (d: RuleHit['dimension']) => clamp(hits.filter((h) => h.dimension === d).reduce((a, h) => a + h.points, 0))
  const base = { urgency: sum('urgency'), intent: sum('intent'), impact: sum('impact') }
  const scores: Scores = { ...base, overall: blend(base, weights) }
  const fresh = parsed.ageDays !== null && parsed.ageDays <= FRESH_SIGNAL_DAYS
  return {
    customer: c,
    parsed,
    versionStatus: vs.status,
    versionsBehind: vs.behind,
    maintenanceGap: gap,
    signalType: getSignalType(parsed),
    accountSize: size,
    scores,
    priority: priorityFromScore(scores.overall),
    opportunityType: classifyOpportunity(parsed, vs, gap),
    hits,
    timeSensitive:
      (parsed.daysUntilRenewal !== null && parsed.daysUntilRenewal <= RENEWAL_WINDOW_DAYS) ||
      parsed.kind === 'support-request' ||
      ((parsed.kind === 'upgrade-page' || parsed.kind === 'trial-download') && fresh),
  }
}

export function rankCustomers(customers: Customer[], weights: Weights = DEFAULT_WEIGHTS): Analysis[] {
  return customers.map((c) => analyzeCustomer(c, weights)).sort((a, b) => b.scores.overall - a.scores.overall)
}

export * from "./likelihood"

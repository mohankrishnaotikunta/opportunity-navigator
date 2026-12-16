import { FRESH_SIGNAL_DAYS, LIKELIHOOD as L, RENEWAL_WINDOW_DAYS } from './constants'
import type { Analysis, HistoryEntry } from './types'

export type LikelihoodBand = 'Low' | 'Medium' | 'High'
/** Won and Lost come from logged outcomes; N/A means the question does not apply (nothing to upgrade). */
export type LikelihoodState = LikelihoodBand | 'Won' | 'Lost' | 'N/A'
export type Confidence = 'Low' | 'Medium' | 'High'

export interface LikelihoodDriver {
  id: string
  label: string
  /** Signed contribution. 0 for notes. */
  points: number
  /** signal: from the data. feedback: from staff actions. note: explanation only. */
  kind: 'signal' | 'feedback' | 'note'
}

export interface LikelihoodLine {
  kind: 'upgrade' | 'migrate' | 'renew'
  title: string
  applicable: boolean
  /** Internal 0 to 100 score. The UI shows the band first. */
  score: number
  band: LikelihoodState
  drivers: LikelihoodDriver[]
}

export interface Likelihood {
  /** Upgrade, or migrate for an end-of-life product. */
  upgrade: LikelihoodLine
  /** Renew, or buy maintenance when it has lapsed. */
  renew: LikelihoodLine
  confidence: { level: Confidence; points: number; reasons: string[] }
  /** The stronger of the two lines. Used for the list filter, sort and analytics. */
  best: { score: number; band: LikelihoodState }
  /** A logged Won or Not interested overrides the estimate. */
  outcome: 'Won' | 'Lost' | null
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)))

export function bandFromScore(score: number): LikelihoodBand {
  if (score >= L.highMin) return 'High'
  if (score >= L.mediumMin) return 'Medium'
  return 'Low'
}

/** Latest decisive outcome in the history, if any. */
function outcomeOf(history: HistoryEntry[]): 'Won' | 'Lost' | null {
  const last = history
    .filter((h) => h.type === 'Won' || h.type === 'Not interested')
    .sort((a, b) => b.at.localeCompare(a.at))[0]
  if (!last) return null
  return last.type === 'Won' ? 'Won' : 'Lost'
}

/** Feedback drivers from staff actions, for one line. Each action type counts once. */
function feedbackDrivers(history: HistoryEntry[], line: 'upgrade' | 'renew'): LikelihoodDriver[] {
  const out: LikelihoodDriver[] = []
  const has = (t: string) => history.some((h) => h.type === t && !h.escalationId)
  for (const t of ['Demo booked', 'Quote opened', 'Quote sent'] as const) {
    if (has(t)) out.push({ id: `fb-${t}`, label: `Staff logged: ${t}`, points: L.feedback[t][line], kind: 'feedback' })
  }
  const tries = history.filter((h) => h.type === 'No answer' || h.type === 'Left voicemail').length
  if (tries >= L.feedback.noAnswerMinTries) {
    const pts = Math.max(L.feedback.noAnswerCap, (tries - L.feedback.noAnswerMinTries + 1) * L.feedback.noAnswerPerExtraTry)
    out.push({ id: 'fb-no-answer', label: `Staff logged ${tries} tries with no answer or only a voicemail`, points: pts, kind: 'feedback' })
  }
  return out
}

function finish(
  kind: LikelihoodLine['kind'],
  title: string,
  drivers: LikelihoodDriver[],
  outcome: 'Won' | 'Lost' | null,
): LikelihoodLine {
  if (outcome) {
    const d: LikelihoodDriver = {
      id: 'outcome',
      label: outcome === 'Won' ? 'Staff logged: Won, so the estimate is set to Won' : 'Staff logged: Not interested, so the estimate is set to Lost',
      points: 0,
      kind: 'feedback',
    }
    return { kind, title, applicable: true, score: outcome === 'Won' ? 100 : 0, band: outcome, drivers: [d, ...drivers] }
  }
  const score = clamp(drivers.reduce((s, d) => s + d.points, 0))
  return { kind, title, applicable: true, score, band: bandFromScore(score), drivers }
}

function upgradeLine(a: Analysis, history: HistoryEntry[], outcome: 'Won' | 'Lost' | null): LikelihoodLine {
  const P = L.upgrade
  const { kind: act, ageDays, daysUntilRenewal } = a.parsed
  const eol = a.versionStatus === 'End-of-life'
  const title = eol ? 'Likelihood to migrate' : 'Likelihood to upgrade'
  const kind = eol ? 'migrate' : 'upgrade'

  if (!eol && a.versionStatus === 'Current' && !outcome) {
    return {
      kind, title, applicable: false, score: 0, band: 'N/A',
      drivers: [{ id: 'current', label: 'Already on the latest version, so there is nothing to upgrade', points: 0, kind: 'note' }],
    }
  }

  const d: LikelihoodDriver[] = [{ id: 'baseline', label: 'Baseline', points: L.baseline, kind: 'signal' }]
  const add = (id: string, label: string, points: number) => d.push({ id, label, points, kind: 'signal' })
  const fresh = ageDays !== null && ageDays <= FRESH_SIGNAL_DAYS

  if (act === 'upgrade-page') fresh ? add('upgrade-page', 'Fresh upgrade-page visit', P.freshUpgradePage) : add('upgrade-page', 'Upgrade-page visit', P.upgradePage)
  if (act === 'trial-download') add('trial', 'Downloaded a trial', P.trialDownload)
  if (act === 'support-request') add('support', 'Asked for technical help', P.supportRequest)
  if (act === 'docs-download') add('docs', 'Downloaded documentation', P.docsDownload)
  if (act === 'renewal-due' && daysUntilRenewal !== null && daysUntilRenewal <= RENEWAL_WINDOW_DAYS)
    add('renewal', `Renewal due in ${daysUntilRenewal} days: a chance to bundle an upgrade`, P.renewalWindow)
  if (act === 'none') add('no-activity', 'No recent activity', P.noActivity)

  if (eol) add('eol', 'End-of-life product: route to migration', P.endOfLife)
  else if (a.versionStatus === 'Major-behind') add('major-behind', `${a.versionsBehind} major versions behind`, P.majorBehind)
  else if (a.versionStatus === 'Behind') add('behind', 'Behind the latest version', P.behind)
  if (a.maintenanceGap) add('gap', 'No maintenance: an upgrade can restart it', P.maintenanceGap)

  return finish(kind, title, [...d, ...feedbackDrivers(history, 'upgrade')], outcome)
}

function renewLine(a: Analysis, history: HistoryEntry[], outcome: 'Won' | 'Lost' | null): LikelihoodLine {
  const P = L.renew
  const { kind: act, daysUntilRenewal } = a.parsed
  const title = a.maintenanceGap ? 'Likelihood to buy maintenance' : 'Likelihood to renew'
  const d: LikelihoodDriver[] = [{ id: 'baseline', label: 'Baseline', points: L.baseline, kind: 'signal' }]
  const add = (id: string, label: string, points: number) => d.push({ id, label, points, kind: 'signal' })

  if (act === 'renewal-due' && daysUntilRenewal !== null && daysUntilRenewal <= RENEWAL_WINDOW_DAYS)
    add('renewal-due', `Renewal due in ${daysUntilRenewal} days`, P.renewalDue)
  if (act === 'support-request') add('support', 'Asked for technical help (maintenance gives support)', P.supportRequest)
  if (act === 'upgrade-page' || act === 'trial-download') add('intent', 'Actively evaluating products', P.upgradeIntent)
  if (act === 'docs-download') add('docs', 'Downloaded documentation', P.docsDownload)
  if (act === 'none') add('no-activity', 'No recent activity', P.noActivity)
  if (a.maintenanceGap) add('lapsed', 'Maintenance has already lapsed', P.maintenanceLapsed)
  else add('active', 'Maintenance is active, so renewing is the default', P.maintenanceActive)
  if (a.versionStatus === 'End-of-life') add('eol', 'End-of-life product: migration comes before maintenance', P.endOfLife)

  return finish('renew', title, [...d, ...feedbackDrivers(history, 'renew')], outcome)
}

/** How sure are we? More independent signals that agree means more confidence. */
function confidenceOf(a: Analysis, outcome: 'Won' | 'Lost' | null, feedbackCount: number) {
  const C = L.confidence
  if (outcome) return { level: 'High' as const, points: C.highMin, reasons: ['A staff member logged the outcome.'] }
  let points = 0
  const reasons: string[] = []
  const strong = ['upgrade-page', 'trial-download', 'support-request', 'renewal-due'].includes(a.parsed.kind)
  if (strong) {
    points += C.strongSignal
    reasons.push('One clear activity signal.')
  } else if (a.parsed.kind === 'docs-download') {
    points += C.weakSignal
    reasons.push('Only a weak signal (documentation download).')
  } else reasons.push('No activity signal at all.')

  const renewalSoon = a.parsed.daysUntilRenewal !== null && a.parsed.daysUntilRenewal <= RENEWAL_WINDOW_DAYS
  if (strong && (a.versionStatus !== 'Current' || a.maintenanceGap || renewalSoon)) {
    points += C.agreement
    reasons.push('Account facts (version, maintenance or renewal date) agree with the signal.')
  }
  if (feedbackCount >= 2) {
    points += C.manyFeedback
    reasons.push('Several staff actions back it up.')
  } else if (feedbackCount === 1) {
    points += C.oneFeedback
    reasons.push('A staff action backs it up.')
  }
  const level = points >= C.highMin ? 'High' : points >= C.mediumMin ? 'Medium' : 'Low'
  return { level: level as 'Low' | 'Medium' | 'High', points, reasons }
}

/**
 * Two separate likelihoods plus a confidence label, from the analysis and the customer's logged history.
 * Pure: it does not change the existing urgency / intent / impact scores.
 */
export function assessLikelihood(a: Analysis, history: HistoryEntry[] = []): Likelihood {
  const outcome = outcomeOf(history)
  const upgrade = upgradeLine(a, history, outcome)
  const renew = renewLine(a, history, outcome)
  const feedbackCount = new Set([...upgrade.drivers, ...renew.drivers].filter((x) => x.kind === 'feedback' && x.id !== 'outcome').map((x) => x.id)).size
  const confidence = confidenceOf(a, outcome, feedbackCount)
  const lines = [upgrade, renew].filter((l) => l.applicable)
  const top = lines.sort((x, y) => y.score - x.score)[0]
  return { upgrade, renew, confidence, best: { score: top.score, band: top.band }, outcome }
}

/** A different approach for accounts that matter but are unlikely to act on their own. */
export function differentApproach(a: Analysis, l: Likelihood): string {
  const feedback = [...l.upgrade.drivers, ...l.renew.drivers].some((d) => d.id === 'fb-no-answer')
  if (feedback) return 'Several tries have gone unanswered. Try another channel or contact, or ask a colleague or the team lead to open a new door.'
  if (a.versionStatus === 'End-of-life') return 'Lead with a migration plan and the end-of-life risk instead of a sales pitch.'
  if (a.signalType === 'Silent') return 'There is no signal to react to. Start with a re-engagement call or a health check on their current system, not a sales pitch.'
  return 'Signals are weak for the next step. Confirm their needs by phone before proposing anything.'
}

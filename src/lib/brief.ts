import { PRODUCT_CATALOG } from './constants'
import type { Analysis } from './types'

export interface Bullet {
  /** Bold keyword, without the colon. */
  lead: string
  text: string
}
export interface Brief {
  happened: Bullet[]
  matters: Bullet[]
  whyNow: Bullet[]
}

export const MAX_WORDS = 12
export const bulletWords = (b: Bullet) => `${b.lead} ${b.text}`.trim().split(/\s+/).length

const when = (a: Analysis) => (a.parsed.ageDays === 1 ? 'yesterday' : a.parsed.ageDays === 0 ? 'today' : 'recently')

/** Short bullets for the customer window: one or two per group, 12 words or fewer each. */
export function briefFor(a: Analysis): Brief {
  const c = a.customer
  const latest = PRODUCT_CATALOG[c.product].latestLabel
  const setup: Bullet = { lead: 'Setup', text: `${c.product} ${c.version}, ${c.licenses} licenses, maintenance ${c.maintenance.toLowerCase()}` }

  const first: Bullet =
    a.parsed.kind === 'upgrade-page' ? { lead: 'Upgrade intent', text: `visited the upgrade page ${when(a)}` }
    : a.parsed.kind === 'support-request' ? { lead: 'Support need', text: 'asked for technical help' }
    : a.parsed.kind === 'trial-download' ? { lead: 'Trial', text: 'downloaded a trial of another product' }
    : a.parsed.kind === 'renewal-due' ? { lead: 'Renewal', text: `due in ${a.parsed.daysUntilRenewal} days` }
    : a.parsed.kind === 'docs-download' ? { lead: 'Reading', text: 'downloaded documentation' }
    : { lead: 'Silent', text: 'no recent activity' }

  const behind = a.versionStatus === 'End-of-life' ? 'end-of-life product' : a.versionsBehind > 0 ? `${a.customer.version} is behind ${latest}` : `${c.version} is current`
  const matters: Bullet[] =
    a.opportunityType === 'Upgrade Lead' ? [{ lead: 'Revenue gap', text: `${c.licenses} licenses have no maintenance` }, { lead: 'Version', text: `${a.versionsBehind} majors behind ${latest}` }]
    : a.opportunityType === 'Renewal' ? [{ lead: 'At risk', text: `maintenance revenue on ${c.licenses} licenses` }, { lead: 'Upgrade window', text: behind }]
    : a.opportunityType === 'Support-to-Sale' ? [{ lead: 'Pain point', text: 'best moment to offer maintenance' }, { lead: 'Footprint', text: `${c.licenses} licenses without maintenance` }]
    : a.opportunityType === 'Cross-sell' ? [{ lead: 'Healthy account', text: 'current version, active maintenance' }, { lead: 'Footprint', text: `${c.licenses} licenses, evaluating another product` }]
    : a.opportunityType === 'Win-back' ? [{ lead: 'Leaking revenue', text: `${c.licenses} licenses, no maintenance` }, { lead: 'Churn risk', text: `silent, and ${behind}` }]
    : a.opportunityType === 'Migrate off EOL' ? [{ lead: 'Unsupported', text: `${c.product} has reached end-of-life` }, { lead: 'Only path', text: `migrate ${c.licenses} licenses` }]
    : [{ lead: 'Low stakes', text: `small footprint, maintenance ${c.maintenance.toLowerCase()}` }, { lead: 'Approach', text: 'keep warm, no sales push' }]

  const whyNow: Bullet[] = []
  if (a.parsed.kind === 'renewal-due') whyNow.push({ lead: 'Deadline', text: `renewal is due in ${a.parsed.daysUntilRenewal} days` })
  else if (a.parsed.kind === 'support-request') whyNow.push({ lead: 'Open request', text: 'they are waiting on an answer' })
  else if (a.parsed.kind === 'upgrade-page') whyNow.push({ lead: 'Fresh signal', text: 'interest fades within days' })
  else if (a.parsed.kind === 'trial-download') whyNow.push({ lead: 'Evaluating', text: 'a trial is a live buying signal' })
  else if (a.parsed.kind === 'docs-download') whyNow.push({ lead: 'Light interest', text: 'a gentle follow-up fits' })
  else whyNow.push({ lead: 'Slipping', text: 'silence raises the risk of churn' })
  if (a.maintenanceGap && a.parsed.kind !== 'none') whyNow.push({ lead: 'Lapsed maintenance', text: 'restart it with the next conversation' })

  return { happened: [first, setup], matters, whyNow }
}

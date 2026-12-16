import type { Product, Weights } from './types'

/** Business assumptions from the brief, kept in one place. */
export const PRODUCT_CATALOG: Record<
  Product,
  { endOfLife: boolean; latestMajor?: number; latestMinor?: number; latestLabel: string }
> = {
  // "TOP Server V7 is the latest major version."
  'TOP Server': { endOfLife: false, latestMajor: 7, latestMinor: 0, latestLabel: 'V7' },
  // "OPC Router V5.7 is the latest version."
  'OPC Router': { endOfLife: false, latestMajor: 5, latestMinor: 7, latestLabel: 'V5.7' },
  // "OPC Data Logger has reached end-of-life."
  'OPC Data Logger': { endOfLife: true, latestLabel: 'end-of-life' },
}

export const DEFAULT_WEIGHTS: Weights = { urgency: 40, intent: 30, impact: 30 }

export const RENEWAL_WINDOW_DAYS = 30
export const FRESH_SIGNAL_DAYS = 2
export const DELAYED_AFTER_DAYS = 7
export const FOLLOW_UP_SOON_DAYS = 2

export const SIZE_MEDIUM_MIN = 10
export const SIZE_LARGE_MIN = 25

export const PRIORITY_HIGH_MIN = 55
export const PRIORITY_MEDIUM_MIN = 35

/** Points awarded by each rule. Each dimension is capped at 100. */
export const POINTS = {
  urgency: {
    renewalDeadline: 85,
    supportRequest: 60,
    freshIntent: 55,
    undatedIntent: 30,
    endOfLife: 40,
    silentSlipping: 35,
  },
  intent: {
    upgradePage: 80,
    freshBonus: 15,
    trialDownload: 70,
    supportRequest: 50,
    renewalWindow: 50,
    docsDownload: 30,
  },
  impact: {
    licensesPerSeat: 1.2,
    licensesCap: 40,
    maintenanceGap: 25,
    majorBehind: 20,
    behind: 10,
    endOfLife: 15,
    largeAccount: 15,
    mediumAccount: 7,
    renewalRevenue: 20,
  },
} as const

export const INSTANT_QUOTE_URL = 'https://quotes.softwaretoolbox.com/request-a-quote'

/** An escalation nobody has responded to after this many days counts as Delayed. */
export const ESCALATION_RESPONSE_DAYS = 2

/** Score at which the priority matrix splits into quadrants. */
export const QUADRANT_SPLIT = 50

export const TEAM_THREAD = 'team'
export const SYSTEM_SENDER = 'system'

/**
 * "Likelihood to act": a transparent, rule-based heuristic. Not a trained model.
 * Every number here is a judgement call, listed in the README.
 */
export const LIKELIHOOD = {
  baseline: 25,
  highMin: 60,
  mediumMin: 35,
  /** A Low-likelihood account is "valuable" when it is High priority or its commercial impact score is at least this. */
  valuableImpactMin: 60,
  /** Likelihood to upgrade (or migrate, for end-of-life products). */
  upgrade: {
    freshUpgradePage: 30,
    upgradePage: 20,
    trialDownload: 15,
    supportRequest: 10,
    docsDownload: 5,
    renewalWindow: 10,
    noActivity: -25,
    majorBehind: 15,
    behind: 8,
    maintenanceGap: 10,
    endOfLife: 15,
  },
  /** Likelihood to renew, or to buy maintenance when it has lapsed. */
  renew: {
    renewalDue: 30,
    supportRequest: 15,
    upgradeIntent: 10,
    docsDownload: 8,
    noActivity: -25,
    maintenanceActive: 20,
    maintenanceLapsed: -10,
    endOfLife: -15,
  },
  /** Adjustments from logged staff actions. Each action type counts once. */
  feedback: {
    'Demo booked': { upgrade: 20, renew: 10 },
    'Quote opened': { upgrade: 10, renew: 10 },
    'Quote sent': { upgrade: 15, renew: 15 },
    /** "No answer" and "Left voicemail" count as tries; from the second try each extra try costs this much, down to the cap. */
    noAnswerMinTries: 2,
    noAnswerPerExtraTry: -10,
    noAnswerCap: -30,
  },
  /** Confidence points: more independent signals that agree means more confidence. */
  confidence: {
    strongSignal: 2,
    weakSignal: 1,
    agreement: 1,
    oneFeedback: 1,
    manyFeedback: 2,
    highMin: 3,
    mediumMin: 2,
  },
} as const

export const LIKELIHOOD_DISCLAIMER = 'Estimate based on activity signals, not a trained model'

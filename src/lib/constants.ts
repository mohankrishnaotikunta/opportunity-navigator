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

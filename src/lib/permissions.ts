import type { Role } from './types'

export interface Permissions {
  log: boolean
  reassign: boolean
  editWeights: boolean
  teamDashboard: boolean
  /** Whether the "mine only" filter is on by default. */
  defaultMine: boolean
}

export const PERMISSIONS: Record<Role, Permissions> = {
  'Sales Rep': { log: true, reassign: false, editWeights: false, teamDashboard: false, defaultMine: true },
  'Account Manager': { log: true, reassign: true, editWeights: false, teamDashboard: false, defaultMine: true },
  'Sales Manager': { log: true, reassign: true, editWeights: true, teamDashboard: true, defaultMine: false },
  'Read-only (Exec)': { log: false, reassign: false, editWeights: false, teamDashboard: true, defaultMine: false },
}

export const DENIED_REASON = {
  log: 'Your role is read-only, so you cannot log actions, send emails or open quotes.',
  reassign: 'Only Account Managers and Sales Managers can reassign customers.',
  editWeights: 'Only Sales Managers can edit the scoring weights.',
} as const

import type { Role } from './types'

export interface Permissions {
  log: boolean
  reassign: boolean
  editWeights: boolean
  escalate: boolean
  /** Respond to escalations: the team lead (Sales Manager). */
  manageEscalations: boolean
  message: boolean
  /** Submit, upvote and comment on ideas. */
  ideas: boolean
  /** Change idea status: the team lead. */
  manageIdeas: boolean
  teamDashboard: boolean
  /** Import customer data from a file. */
  importData: boolean
  /** Whether the "mine only" filter is on by default. */
  defaultMine: boolean
}

export const PERMISSIONS: Record<Role, Permissions> = {
  'Sales Rep': { log: true, reassign: false, editWeights: false, escalate: true, manageEscalations: false, message: true, ideas: true, manageIdeas: false, teamDashboard: false, importData: false, defaultMine: true },
  'Account Manager': { log: true, reassign: true, editWeights: false, escalate: true, manageEscalations: false, message: true, ideas: true, manageIdeas: false, teamDashboard: false, importData: true, defaultMine: true },
  'Sales Manager': { log: true, reassign: true, editWeights: true, escalate: false, manageEscalations: true, message: true, ideas: true, manageIdeas: true, teamDashboard: true, importData: true, defaultMine: false },
  'Read-only (Exec)': { log: false, reassign: false, editWeights: false, escalate: false, manageEscalations: false, message: false, ideas: false, manageIdeas: false, teamDashboard: true, importData: false, defaultMine: false },
}

export const DENIED_REASON = {
  log: 'Your role is read-only, so you cannot log actions, send emails or open quotes.',
  reassign: 'Only Account Managers and Sales Managers can reassign customers.',
  editWeights: 'Only Sales Managers can edit the scoring weights.',
  escalate: 'Only Sales Reps and Account Managers can escalate to the team lead.',
  manageEscalations: 'Only the team lead (Sales Manager) can respond to escalations.',
  message: 'Your role is read-only, so you cannot post messages.',
  ideas: 'Your role is read-only, so you can view ideas but not post, vote or comment.',
  importData: 'Only Sales Managers and Account Managers can import customer data.',
  manageIdeas: 'Only the team lead (Sales Manager) can change an idea\'s status.',
} as const

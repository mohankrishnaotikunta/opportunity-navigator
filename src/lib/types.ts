export type Product = 'TOP Server' | 'OPC Router' | 'OPC Data Logger'
export type Maintenance = 'Active' | 'Inactive'

/** A customer exactly as given in the GTM challenge PDF. */
export interface Customer {
  id: string
  name: string
  product: Product
  version: string
  maintenance: Maintenance
  recentActivity: string
  licenses: number
}

export type ActivityKind =
  | 'upgrade-page'
  | 'trial-download'
  | 'support-request'
  | 'renewal-due'
  | 'docs-download'
  | 'none'

export interface ParsedActivity {
  kind: ActivityKind
  /** Age of the signal in days, when the text states one ("yesterday" = 1). */
  ageDays: number | null
  /** Parsed from "Renewal due in N days". */
  daysUntilRenewal: number | null
}

export type VersionStatus = 'Current' | 'Behind' | 'Major-behind' | 'End-of-life'
export type SignalType = 'Intent' | 'Support need' | 'Deadline' | 'Engagement' | 'Silent'
export type AccountSize = 'Small' | 'Medium' | 'Large'
export type Priority = 'High' | 'Medium' | 'Low'
export type Dimension = 'urgency' | 'intent' | 'impact'

export type OpportunityType =
  | 'Upgrade Lead'
  | 'Renewal'
  | 'Support-to-Sale'
  | 'Cross-sell'
  | 'Win-back'
  | 'Migrate off EOL'
  | 'Nurture'

export interface Weights {
  urgency: number
  intent: number
  impact: number
}

/** One scoring rule that fired, with its point contribution. */
export interface RuleHit {
  id: string
  dimension: Dimension
  points: number
  label: string
  detail: string
}

export interface Scores {
  urgency: number
  intent: number
  impact: number
  overall: number
}

export interface Analysis {
  customer: Customer
  parsed: ParsedActivity
  versionStatus: VersionStatus
  /** Majors behind for TOP Server, minors behind for OPC Router, 0 otherwise. */
  versionsBehind: number
  maintenanceGap: boolean
  signalType: SignalType
  accountSize: AccountSize
  scores: Scores
  priority: Priority
  opportunityType: OpportunityType
  hits: RuleHit[]
  /** Renewal deadline, support request or very fresh intent. */
  timeSensitive: boolean
}

// ---------- staff, roles, history ----------
export type Role = 'Sales Rep' | 'Account Manager' | 'Sales Manager' | 'Read-only (Exec)'

export interface Staff {
  id: string
  name: string
  role: Role
  initials: string
  color: string
}

/** One customer-data import, kept so it can be shown in Activity and undone. */
export interface ImportRecord {
  id: string
  staffId: string
  fileName: string
  at: string
  /** Ids of customers this import created. */
  added: string[]
  /** Customers this import changed, as they were before. */
  updated: Customer[]
  skipped: number
  invalid: number
  /** Set when the import was undone. */
  undoneAt?: string
}

export const ACTION_TYPES = [
  'Called',
  'Emailed',
  'Quote sent',
  'Demo booked',
  'Left voicemail',
  'No answer',
  'Not interested',
  'Escalated',
  'Won',
  'Other',
] as const
export type LoggableAction = (typeof ACTION_TYPES)[number]
export type HistoryType =
  | LoggableAction
  | 'Quote opened'
  | 'Reassigned'
  | 'Escalation accepted'
  | 'Sent back with guidance'
  | 'Escalation resolved'

export interface HistoryEntry {
  id: string
  customerId: string
  staffId: string
  type: HistoryType
  note: string
  /** yyyy-mm-dd */
  followUpDate?: string
  /** ISO timestamp */
  at: string
  fromRepId?: string
  toRepId?: string
  /** Set on entries written by the escalation workflow (these are not customer outreach). */
  escalationId?: string
}

export type EngagementStatus =
  | 'To approach'
  | 'Approached'
  | 'Follow-up due'
  | 'Delayed'
  | 'Escalated'
  | 'Closed / Won'

export interface Assignment {
  repId: string
  /** ISO timestamp of when the account landed in this rep's queue. */
  assignedAt: string
}

// ---------- escalation ----------
export const ESCALATION_REASONS = [
  'Needs pricing approval',
  'Technical issue beyond me',
  'Large or strategic account',
  'Customer upset or at risk',
  'Need senior contact',
  'Other',
] as const
export type EscalationReason = (typeof ESCALATION_REASONS)[number]
export type EscalationUrgency = 'Normal' | 'Urgent'
export type EscalationStatus = 'Pending' | 'Accepted' | 'Sent back' | 'Resolved'

export interface Escalation {
  id: string
  customerId: string
  /** Who raised it (shown as "raised by"). */
  raisedBy: string
  /** The rep who owned the account when it was escalated; it returns here on send-back or resolve. */
  originalRepId: string
  leadId: string
  reason: EscalationReason
  urgency: EscalationUrgency
  note: string
  /** ISO timestamp */
  at: string
  status: EscalationStatus
  respondedAt?: string
  respondedBy?: string
  responseNote?: string
}

// ---------- messaging (simulated, local only) ----------
export interface Message {
  id: string
  /** 'team' or a customer id. */
  threadId: string
  /** A staff id, or 'system' for auto-posted events. */
  senderId: string
  /** For system messages: the staff member whose action caused it (so it does not notify them). */
  actorId?: string
  text: string
  /** ISO timestamp */
  at: string
  /** Staff ids mentioned (resolved from @name and @lead). */
  mentions: string[]
}

// ---------- idea drop box ----------
export const IDEA_CATEGORIES = ['Process', 'Product or pricing', 'Customer approach', 'Tool or app improvement', 'Other'] as const
export type IdeaCategory = (typeof IDEA_CATEGORIES)[number]
export type IdeaImpact = 'Low' | 'Medium' | 'High'
export const IDEA_STATUSES = ['New', 'Under review', 'Planned', 'Done', 'Declined'] as const
export type IdeaStatus = (typeof IDEA_STATUSES)[number]

export interface IdeaComment {
  id: string
  staffId: string
  text: string
  at: string
}

/**
 * The stored idea. authorId is kept so authors can find their own ideas and get notified,
 * but the UI only ever receives an IdeaView, which never contains it for other viewers.
 */
export interface Idea {
  id: string
  authorId: string
  anonymous: boolean
  problem: string
  solution: string
  category: IdeaCategory
  impact: IdeaImpact
  customerId?: string
  at: string
  status: IdeaStatus
  /** Required when the lead chooses Done or Declined. */
  statusReason?: string
  statusChangedAt?: string
  statusChangedBy?: string
  /** Staff ids who upvoted (one vote each). */
  votes: string[]
  comments: IdeaComment[]
  /** Clearly labelled sample data. */
  sample?: boolean
}

export type IdeaEventType = 'Idea submitted' | 'Idea status changed' | 'Idea decision'

/** Append-only log of idea submissions, status changes and decisions. */
export interface IdeaEvent {
  id: string
  ideaId: string
  /** The actor: the author for a submission, the lead for a status change. */
  staffId: string
  type: IdeaEventType
  note: string
  at: string
  /** True for the submission of an anonymous idea: the visible feed hides the actor. */
  anonymous?: boolean
}

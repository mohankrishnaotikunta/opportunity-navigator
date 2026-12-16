import type { EngagementStatus } from './types'

export type Section = 'today' | 'customers' | 'team' | 'insights' | 'activity'
export type TeamTab = 'chat' | 'escalations' | 'ideas' | 'performance'

export interface Route {
  section: Section
  tab?: TeamTab
  /** Customers page: pre-selected status filter, e.g. from the Today donut. */
  status?: EngagementStatus
  /** Staff profile id (shown under Activity). */
  staffId?: string
}

const STATUSES: EngagementStatus[] = ['To approach', 'Approached', 'Follow-up due', 'Delayed', 'Escalated', 'Closed / Won']
const TABS: TeamTab[] = ['chat', 'escalations', 'ideas', 'performance']

/** Parses the URL hash. Older links (#/ideas, #/escalations, #/analytics) keep working. */
export function parseRoute(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#/, '').split('?')
  const parts = path.split('/').filter(Boolean)
  const [first, second] = parts
  switch (first) {
    case undefined:
    case 'today':
      return { section: 'today' }
    case 'customers': {
      const status = new URLSearchParams(query).get('status') as EngagementStatus | null
      return { section: 'customers', status: status && STATUSES.includes(status) ? status : undefined }
    }
    case 'team':
      return { section: 'team', tab: TABS.includes(second as TeamTab) ? (second as TeamTab) : 'chat' }
    case 'escalations':
      return { section: 'team', tab: 'escalations' }
    case 'ideas':
      return { section: 'team', tab: 'ideas' }
    case 'analytics':
    case 'insights':
      return { section: 'insights' }
    case 'staff':
      return { section: 'activity', staffId: second }
    case 'activity':
      return { section: 'activity' }
    default:
      return { section: 'today' }
  }
}

export const customersHref = (status?: EngagementStatus) => (status ? `#/customers?status=${encodeURIComponent(status)}` : '#/customers')

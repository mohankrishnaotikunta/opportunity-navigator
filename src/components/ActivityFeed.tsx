import { historyText, useStore } from '../lib/store'
import { timeAgo } from '../lib/format'
import { SEED_CUSTOMERS } from '../lib/seed'
import { Avatar, LiveDot } from './ui'

export function ActivityFeed({ limit = 6, onOpen }: { limit?: number; onOpen: (customerId: string) => void }) {
  const { history, getStaff, now } = useStore()
  const items = history.slice(0, limit)
  return (
    <section aria-labelledby="feed-h" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 id="feed-h" className="text-sm font-semibold text-slate-900">Recent activity</h2>
        <LiveDot />
      </div>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No actions logged yet.</p>
      ) : (
        <ul aria-live="polite" className="mt-3 space-y-3">
          {items.map((e, i) => {
            const s = getStaff(e.staffId)
            const c = SEED_CUSTOMERS.find((x) => x.id === e.customerId)!
            return (
              <li key={e.id} className={`flex gap-2 rounded-md ${i === 0 && now - new Date(e.at).getTime() < 8000 ? 'flash' : ''}`}>
                <Avatar staff={s} />
                <div className="min-w-0 text-sm">
                  <p className="text-slate-800">
                    <span className="font-semibold">{s.name}</span> · {historyText(e, getStaff)} ·{' '}
                    <button type="button" onClick={() => onOpen(c.id)} className="font-medium text-indigo-700 hover:underline">{c.name}</button>
                  </p>
                  <p className="text-xs text-slate-500">{timeAgo(e.at, now)}</p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <a href="#/activity" className="mt-3 inline-block text-sm font-medium text-indigo-700 hover:underline">View all activity →</a>
    </section>
  )
}

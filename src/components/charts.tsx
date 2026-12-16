import { Cell, Pie, PieChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, CartesianGrid, ReferenceLine } from 'recharts'
import type { Row } from '../lib/store'
import type { EngagementStatus } from '../lib/types'
import { STATUS_COLOR, STATUSES } from './ui'

export function PipelineDonut({
  rows,
  selected,
  onSelect,
  statuses = STATUSES,
  title = 'Engagement pipeline',
  hint = 'Click a slice or a legend item to filter the list.',
}: {
  rows: Row[]
  selected: EngagementStatus | null
  onSelect: (s: EngagementStatus | null) => void
  statuses?: EngagementStatus[]
  title?: string
  hint?: string
}) {
  const data = statuses.map((s) => ({ name: s, value: rows.filter((r) => r.status === s).length }))
  const total = data.reduce((n, d) => n + d.value, 0)
  const summary = data.map((d) => `${d.name}: ${d.value}`).join(', ')
  const toggle = (s: EngagementStatus) => onSelect(selected === s ? null : s)
  const visible = data.filter((d) => d.value > 0)

  return (
    <section aria-labelledby="pipeline-h" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 id="pipeline-h" className="text-sm font-semibold text-slate-900">{title}</h2>
      <p className="text-xs text-slate-500">{hint}</p>
      <div className="relative mx-auto mt-2 h-44 w-44" role="img" aria-label={`Engagement pipeline donut chart. ${summary}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie data={total ? visible : [{ name: 'none', value: 1 }]} dataKey="value" innerRadius={52} outerRadius={80} paddingAngle={visible.length > 1 ? 2 : 0} stroke="none" onClick={(d) => d?.name && toggle(d.name as EngagementStatus)} cursor="pointer">
              {(total ? visible : [{ name: 'none' }]).map((d) => (
                <Cell key={d.name} fill={STATUS_COLOR[d.name as EngagementStatus] ?? 'var(--color-slate-200)'} opacity={selected && selected !== d.name ? 0.25 : 1} />
              ))}
            </Pie>
            <Tooltip formatter={(v, n) => [`${v} customer${v === 1 ? '' : 's'}`, n]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tabular-nums text-slate-900">{total}</span>
          <span className="text-xs text-slate-500">customers</span>
        </div>
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-1">
        {data.map((d) => (
          <li key={d.name}>
            <button
              type="button"
              aria-pressed={selected === d.name}
              onClick={() => toggle(d.name as EngagementStatus)}
              className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-sm hover:bg-slate-50 ${selected === d.name ? 'bg-indigo-50 font-semibold' : ''}`}
            >
              <span className="inline-flex items-center gap-2 text-slate-700">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[d.name as EngagementStatus] }} />
                {d.name}
              </span>
              <span className="tabular-nums text-slate-900">{d.value}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export const urgencyColor = (u: number) => (u >= 67 ? '#dc2626' : u >= 34 ? '#d97706' : '#64748b')

/** 2x2 map: x = intent, y = commercial impact, size = licenses, colour = urgency. */
export function BubbleMap({ rows, onOpen }: { rows: Row[]; onOpen: (id: string) => void }) {
  const data = rows.map((r) => ({
    id: r.analysis.customer.id,
    name: r.analysis.customer.name,
    x: r.analysis.scores.intent,
    y: r.analysis.scores.impact,
    z: r.analysis.customer.licenses,
    u: r.analysis.scores.urgency,
  }))
  return (
    <section aria-labelledby="map-h" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 id="map-h" className="text-sm font-semibold text-slate-900">Opportunity map</h2>
      <p className="text-xs text-slate-500">
        Right = more intent. Up = more commercial impact. Bigger bubble = more licenses. Colour = urgency (red high, amber medium, slate low). Click a bubble to open it.
      </p>
      <div className="mt-2 h-[420px]" role="img" aria-label={`Bubble chart of ${data.length} customers by intent and commercial impact. ${data.map((d) => `${d.name}: intent ${d.x}, impact ${d.y}, ${d.z} licenses, urgency ${d.u}`).join('; ')}.`}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 16, right: 24, bottom: 28, left: 8 }} accessibilityLayer={false}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" />
            <XAxis type="number" dataKey="x" domain={[0, 100]} name="Intent" label={{ value: 'Intent →', position: 'insideBottom', offset: -16, fill: 'var(--color-slate-600)', fontSize: 12 }} tick={{ fontSize: 12, fill: 'var(--color-slate-600)' }} />
            <YAxis type="number" dataKey="y" domain={[0, 100]} name="Impact" label={{ value: 'Commercial impact →', angle: -90, position: 'insideLeft', fill: 'var(--color-slate-600)', fontSize: 12 }} tick={{ fontSize: 12, fill: 'var(--color-slate-600)' }} />
            <ZAxis type="number" dataKey="z" range={[400, 2600]} name="Licenses" />
            <ReferenceLine x={50} stroke="var(--color-slate-400)" strokeDasharray="4 4" />
            <ReferenceLine y={50} stroke="var(--color-slate-400)" strokeDasharray="4 4" />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ payload }) => {
              const p = payload?.[0]?.payload
              if (!p) return null
              return (
                <div className="rounded-lg border border-slate-200 bg-white p-2 text-xs shadow">
                  <div className="font-semibold text-slate-900">{p.name}</div>
                  <div>Intent {p.x} · Impact {p.y}</div>
                  <div>{p.z} licenses · Urgency {p.u}</div>
                </div>
              )
            }} />
            <Scatter data={data} cursor="pointer" onClick={(d) => { const id = (d as unknown as { payload?: { id?: string }; id?: string })?.payload?.id ?? (d as unknown as { id?: string })?.id; if (id) onOpen(id) }}>
              {data.map((d) => (
                <Cell key={d.id} fill={urgencyColor(d.u)} fillOpacity={0.75} stroke={urgencyColor(d.u)} />
              ))}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-2 flex flex-wrap gap-2">
        {data.map((d) => (
          <li key={d.id}>
            <button type="button" onClick={() => onOpen(d.id)} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50">
              <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: urgencyColor(d.u) }} />
              {d.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

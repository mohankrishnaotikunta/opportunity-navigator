import { assessDrift, driftCounts } from '../lib/drift'
import { DriftChip } from './Journey'
import { useMemo, useState, type ReactNode } from 'react'
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from 'recharts'
import {
  funnel, generateInsights, highValueLowLikelihood, likelihoodBands, maintenanceCoverage, pct, portfolioAverages, quadrantOf, signalMix, stakeByType, teamPerformance, versionHealth,
} from '../lib/analytics'
import { shortName } from '../lib/copy'
import { useStore } from '../lib/store'
import { urgencyColor } from './charts'
import { BandChip } from './Likelihood'
import { IdeasPanel } from './Ideas'
import { LIKELIHOOD_DISCLAIMER } from '../lib/constants'
import { PriorityBadge } from './ui'
import { ScoreBreakdown } from './ScoreBreakdown'

const axis = { fontSize: 12, fill: 'var(--color-slate-600)' }
const PROXY = 'licenses at stake (proxy for revenue)'

function Card({ title, caption, summary, children, wide }: { title: string; caption: string; summary: string; children: ReactNode; wide?: boolean }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${wide ? 'lg:col-span-2' : ''}`}>
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-700"><span className="font-semibold">So what: </span>{caption}</p>
      <div role="img" aria-label={`${title}. ${summary}`}>{children}</div>
    </section>
  )
}

export function AnalyticsPage({ onOpen }: { onOpen: (id: string) => void }) {
  const { rows, can, staff, history, assignments, escalations } = useStore()
  const analyses = useMemo(() => rows.map((r) => r.analysis), [rows])
  const [pick, setPick] = useState('')
  const picked = analyses.find((a) => a.customer.id === pick) ?? analyses[0]

  const total = analyses.reduce((s, a) => s + a.customer.licenses, 0)
  const cov = maintenanceCoverage(analyses)
  const vh = versionHealth(analyses)
  const stake = stakeByType(rows)
  const signals = signalMix(analyses)
  const fn = funnel(rows)
  const avgs = portfolioAverages(analyses)
  const bands = likelihoodBands(rows)
  const lowValue = highValueLowLikelihood(rows)
  const highCount = (k: 'upgrade' | 'renew') => bands.find((b) => b.band === 'High')![k]
  const insights = generateInsights(rows)
  const drift = driftCounts(analyses)
  const drifting = analyses.filter((a) => assessDrift(a).state === 'Drifting')
  const team = teamPerformance({ staff, history, assignments, escalations, statuses: Object.fromEntries(rows.map((r) => [r.analysis.customer.id, r.status])) })

  const points = analyses.map((a) => ({
    id: a.customer.id, name: a.customer.name, short: shortName(a.customer.name),
    x: a.scores.intent, y: a.scores.impact, z: a.customer.licenses, u: a.scores.urgency, q: quadrantOf(a.scores.intent, a.scores.impact),
  }))
  const actNow = points.filter((p) => p.q === 'Act now')

  const worstProduct = [...cov.byProduct].sort((a, b) => b.uncovered - a.uncovered)[0]
  const outdatedLic = vh.totals.Behind + vh.totals['Major-behind'] + vh.totals['End-of-life']
  const silent = signals.find((s) => s.signal === 'Silent')?.count ?? 0
  const intent = signals.find((s) => s.signal === 'Intent')?.count ?? 0
  const slowest = [...team].filter((t) => t.avgDaysToFirstTouch !== null).sort((a, b) => b.avgDaysToFirstTouch! - a.avgDaysToFirstTouch!)[0]
  const topRule = picked ? [...picked.hits].sort((a, b) => b.points - a.points)[0] : undefined

  const tip = { contentStyle: { borderRadius: 8, border: '1px solid var(--color-slate-200)', background: 'var(--color-white)', color: 'var(--color-slate-900)', fontSize: 12 } }
  const h = (n: number) => ({ height: n })

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Analytics</h1>
        <p className="text-sm text-slate-600">
          Everything here is computed from the seven customers in the brief. Licenses are used as the stand-in for commercial size: {PROXY}. No revenue figures exist in the data.
        </p>
      </div>

      <section aria-labelledby="insights-h" className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
        <h2 id="insights-h" className="text-sm font-semibold text-indigo-900">Key insights</h2>
        {insights.length === 0 ? <p className="mt-2 text-sm text-slate-600">No data to analyse.</p> : (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-800">{insights.map((t) => <li key={t}>{t}</li>)}</ul>
        )}
      </section>

      <section aria-labelledby="drift-h" className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="drift-h" className="text-sm font-semibold text-slate-900">Drifting customers: {drift.Drifting} of {analyses.length}</h2>
          <p className="text-xs text-slate-600">{drift.Healthy} healthy · {drift.Cooling} cooling · {drift.Drifting} drifting</p>
        </div>
        <p className="text-xs text-slate-600">Drift looks at three things: whether maintenance has lapsed, how far behind the latest version they are, and whether they have been active. It uses no dates.</p>
        {drifting.length === 0 ? <p className="mt-2 text-sm text-slate-700">No customer is drifting.</p> : (
          <ul className="mt-2 divide-y divide-slate-100">
            {drifting.map((a) => (
              <li key={a.customer.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span><button type="button" onClick={() => onOpen(a.customer.id)} className="font-medium text-indigo-700 hover:underline">{a.customer.name}</button> <span className="text-slate-600">· {a.customer.licenses} licenses · {assessDrift(a).reason.slice('Drifting: '.length)}</span></span>
                <DriftChip analysis={a} mini />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Maintenance coverage by product (licenses)"
          caption={`${pct(cov.uncovered, cov.total)}% of licenses (${cov.uncovered} of ${cov.total}) have no maintenance, most of them on ${worstProduct.product}.`}
          summary={cov.byProduct.map((p) => `${p.product}: ${p.covered} covered, ${p.uncovered} not covered`).join('; ')}
        >
          <div style={h(220)}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cov.byProduct} layout="vertical" margin={{ left: 8, right: 16 }} accessibilityLayer={false}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" horizontal={false} />
                <XAxis type="number" tick={axis} allowDecimals={false} />
                <YAxis type="category" dataKey="product" width={110} tick={axis} />
                <Tooltip {...tip} />
                <Legend />
                <Bar dataKey="covered" name="Covered" stackId="a" fill="#059669" />
                <Bar dataKey="uncovered" name="No maintenance" stackId="a" fill="#be123c" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          title="Version health by product (licenses)"
          caption={`${outdatedLic} of ${total} licenses are not on the latest version, and ${vh.totals['End-of-life']} are on an end-of-life product.`}
          summary={vh.byProduct.map((p) => `${p.product}: current ${p.Current}, behind ${p.Behind}, major-behind ${p['Major-behind']}, end-of-life ${p['End-of-life']}`).join('; ')}
        >
          <div style={h(220)}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={vh.byProduct} layout="vertical" margin={{ left: 8, right: 16 }} accessibilityLayer={false}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" horizontal={false} />
                <XAxis type="number" tick={axis} allowDecimals={false} />
                <YAxis type="category" dataKey="product" width={110} tick={axis} />
                <Tooltip {...tip} />
                <Legend />
                <Bar dataKey="Current" stackId="a" fill="#059669" />
                <Bar dataKey="Behind" stackId="a" fill="#d97706" />
                <Bar dataKey="Major-behind" stackId="a" fill="#dc2626" />
                <Bar dataKey="End-of-life" stackId="a" fill="var(--color-slate-600)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          title={`By opportunity type: ${PROXY}`}
          caption={stake[0] ? `${stake[0].type} is the largest pool with ${stake[0].licenses} licenses across ${stake[0].customers} customer${stake[0].customers === 1 ? '' : 's'}.` : 'No open opportunities.'}
          summary={stake.map((s) => `${s.type}: ${s.licenses} licenses`).join('; ') || 'No data'}
        >
          {stake.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">All customers are closed.</p> : (
            <div style={h(260)}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stake} layout="vertical" margin={{ left: 8, right: 24 }} accessibilityLayer={false}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" horizontal={false} />
                  <XAxis type="number" tick={axis} allowDecimals={false} />
                  <YAxis type="category" dataKey="type" width={120} tick={axis} />
                  <Tooltip {...tip} formatter={(v) => [`${v} licenses`, 'At stake']} />
                  <Bar dataKey="licenses" fill="#4f46e5" radius={[0, 4, 4, 0]}><LabelList dataKey="licenses" position="right" fontSize={12} fill="var(--color-slate-700)" /></Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card
          title="Signal mix (customers)"
          caption={`${silent} customer${silent === 1 ? ' is' : 's are'} silent and ${intent} ${intent === 1 ? 'is' : 'are'} showing buying intent, so some outreach must start without a trigger.`}
          summary={signals.map((s) => `${s.signal}: ${s.count}`).join('; ')}
        >
          <div style={h(260)}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={signals} margin={{ right: 8 }} accessibilityLayer={false}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" vertical={false} />
                <XAxis dataKey="signal" tick={axis} interval={0} />
                <YAxis allowDecimals={false} tick={axis} />
                <Tooltip {...tip} formatter={(v) => [`${v} customer${v === 1 ? '' : 's'}`, 'Count']} />
                <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]}><LabelList dataKey="count" position="top" fontSize={12} fill="var(--color-slate-700)" /></Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          wide
          title="Priority matrix"
          caption={actNow.length ? `${actNow.length} customer${actNow.length === 1 ? ' is' : 's are'} in "Act now": ${actNow.map((p) => p.short).join(', ')}.` : 'Nobody is in "Act now".'}
          summary={points.map((p) => `${p.name}: ${p.q}, intent ${p.x}, impact ${p.y}, ${p.z} licenses, urgency ${p.u}`).join('; ')}
        >
          <p className="mt-1 text-xs text-slate-500">X = intent, Y = commercial impact, bubble size = licenses, colour = urgency (red high, amber medium, slate low). Click a bubble to open it.</p>
          <div style={h(460)}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 32, bottom: 28, left: 8 }} accessibilityLayer={false}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" />
                <ReferenceArea x1={50} x2={110} y1={50} y2={125} fill="var(--color-red-100)" fillOpacity={0.35} label={{ value: 'Act now', position: 'insideTopRight', fill: 'var(--color-red-800)', fontSize: 13, fontWeight: 600 }} />
                <ReferenceArea x1={-10} x2={50} y1={50} y2={125} fill="var(--color-indigo-100)" fillOpacity={0.35} label={{ value: 'Protect', position: 'insideTopLeft', fill: 'var(--color-indigo-800)', fontSize: 13, fontWeight: 600 }} />
                <ReferenceArea x1={50} x2={110} y1={-10} y2={50} fill="var(--color-slate-100)" fillOpacity={0.6} label={{ value: 'Nurture', position: 'insideBottomRight', fill: 'var(--color-slate-700)', fontSize: 13, fontWeight: 600 }} />
                <ReferenceArea x1={-10} x2={50} y1={-10} y2={50} fill="var(--color-slate-50)" fillOpacity={0.6} label={{ value: 'Monitor', position: 'insideBottomLeft', fill: 'var(--color-slate-700)', fontSize: 13, fontWeight: 600 }} />
                <ReferenceLine x={50} stroke="var(--color-slate-400)" strokeDasharray="4 4" />
                <ReferenceLine y={50} stroke="var(--color-slate-400)" strokeDasharray="4 4" />
                <XAxis type="number" dataKey="x" domain={[-10, 110]} ticks={[0, 25, 50, 75, 100]} name="Intent" tick={axis} label={{ value: 'Intent →', position: 'insideBottom', offset: -16, fill: 'var(--color-slate-600)', fontSize: 12 }} />
                <YAxis type="number" dataKey="y" domain={[-10, 125]} ticks={[0, 25, 50, 75, 100]} name="Impact" tick={axis} label={{ value: 'Commercial impact →', angle: -90, position: 'insideLeft', fill: 'var(--color-slate-600)', fontSize: 12 }} />
                <ZAxis type="number" dataKey="z" range={[500, 3000]} name="Licenses" />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ payload }) => {
                  const p = payload?.[0]?.payload
                  if (!p) return null
                  return <div className="rounded-lg border border-slate-200 bg-white p-2 text-xs shadow"><div className="font-semibold text-slate-900">{p.name} · {p.q}</div><div>Intent {p.x} · Impact {p.y}</div><div>{p.z} licenses · Urgency {p.u}</div></div>
                }} />
                <Scatter data={points} cursor="pointer" onClick={(d) => { const id = (d as unknown as { payload?: { id?: string } })?.payload?.id; if (id) onOpen(id) }}>
                  {points.map((p) => <Cell key={p.id} fill={urgencyColor(p.u)} fillOpacity={0.75} stroke={urgencyColor(p.u)} />)}
                  <LabelList dataKey="short" position="top" offset={14} fontSize={12} fill="var(--color-slate-900)" />
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          title="Customers by likelihood band"
          caption={`${highCount('upgrade')} customer${highCount('upgrade') === 1 ? ' is' : 's are'} likely to upgrade or migrate and ${highCount('renew')} to renew or buy maintenance. ${LIKELIHOOD_DISCLAIMER}.`}
          summary={bands.map((b) => `${b.band}: ${b.upgrade} upgrade or migrate, ${b.renew} renew`).join('; ')}
        >
          <div style={h(240)}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bands} margin={{ left: -16, right: 8 }} accessibilityLayer={false}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" vertical={false} />
                <XAxis dataKey="band" tick={axis} />
                <YAxis allowDecimals={false} tick={axis} />
                <Tooltip {...tip} />
                <Legend />
                <Bar dataKey="upgrade" name="Upgrade or migrate" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="renew" name="Renew or maintenance" fill="#0891b2" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">High priority or high stake, but low likelihood</h2>
          <p className="mt-1 text-sm text-slate-700">
            <span className="font-semibold">So what: </span>
            {lowValue.length ? `${lowValue.length} valuable account${lowValue.length === 1 ? '' : 's'} (${lowValue.reduce((s, x) => s + x.row.analysis.customer.licenses, 0)} licenses) will not act on their own and need a different approach.` : 'No valuable account has a low likelihood.'}
          </p>
          {lowValue.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">Nothing to show.</p> : (
            <ul className="mt-3 space-y-3">
              {lowValue.map(({ row: r, approach }) => (
                <li key={r.analysis.customer.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => onOpen(r.analysis.customer.id)} className="font-semibold text-indigo-700 hover:underline">{r.analysis.customer.name}</button>
                    <PriorityBadge priority={r.analysis.priority} score={r.analysis.scores.overall} />
                    <BandChip band={r.likelihood.best.band} />
                    <span className="text-xs text-slate-500">{r.analysis.customer.licenses} licenses · impact {r.analysis.scores.impact} · {r.likelihood.confidence.level} confidence</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700"><span className="font-semibold">Try instead: </span>{approach}</p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-500">Valuable means High priority, or a commercial impact score of 60 or more. {LIKELIHOOD_DISCLAIMER}.</p>
        </section>

        <Card
          wide={!can.teamDashboard}
          title="Funnel from logged actions (customers)"
          caption={`${fn.stages[1].count} of ${fn.stages[0].count} customers have been approached, ${fn.stages[2].count} reached a quote and ${fn.stages[3].count} won. ${fn.delayed} delayed, ${fn.escalated} escalated.`}
          summary={`${fn.stages.map((s) => `${s.label}: ${s.count}`).join(', ')}. Delayed ${fn.delayed}. Escalated ${fn.escalated}.`}
        >
          <div style={h(220)}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fn.stages} layout="vertical" margin={{ left: 8, right: 24 }} accessibilityLayer={false}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={axis} domain={[0, Math.max(1, fn.stages[0].count)]} />
                <YAxis type="category" dataKey="label" width={100} tick={axis} />
                <Tooltip {...tip} formatter={(v) => [`${v} customer${v === 1 ? '' : 's'}`, 'Reached']} />
                <Bar dataKey="count" fill="#4f46e5" radius={[0, 4, 4, 0]}><LabelList dataKey="count" position="right" fontSize={12} fill="var(--color-slate-700)" /></Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex gap-3 text-sm">
            <span className="rounded-lg bg-rose-50 px-3 py-1 font-medium text-rose-800">Delayed: {fn.delayed}</span>
            <span className="rounded-lg bg-violet-50 px-3 py-1 font-medium text-violet-800">Escalated: {fn.escalated}</span>
          </div>
        </Card>

        {can.teamDashboard && (
          <Card
            title="Team performance"
            caption={slowest ? `${slowest.staff.name} takes longest to first touch (${slowest.avgDaysToFirstTouch!.toFixed(1)} days on average).` : 'No first touches recorded yet.'}
            summary={team.map((t) => `${t.staff.name}: ${t.actions} actions, ${t.delayed} delayed, ${t.escalationsRaised} escalations raised`).join('; ')}
          >
            <div style={h(220)}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={team.map((t) => ({ name: t.staff.name.split(' ')[0], Actions: t.actions, Delayed: t.delayed, Escalations: t.escalationsRaised }))} margin={{ left: -16, right: 8 }} accessibilityLayer={false}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-slate-200)" vertical={false} />
                  <XAxis dataKey="name" tick={axis} />
                  <YAxis allowDecimals={false} tick={axis} />
                  <Tooltip {...tip} />
                  <Legend />
                  <Bar dataKey="Actions" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Delayed" fill="#be123c" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Escalations" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table className="mt-2 w-full text-left text-sm">
              <caption className="sr-only">Average days from assignment to first touch, per rep</caption>
              <thead className="text-xs uppercase tracking-wide text-slate-500"><tr><th scope="col" className="py-1">Rep</th><th scope="col">Avg days to first touch</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {team.map((t) => <tr key={t.staff.id}><td className="py-1">{t.staff.name}</td><td className="tabular-nums">{t.avgDaysToFirstTouch === null ? '—' : t.avgDaysToFirstTouch.toFixed(1)}</td></tr>)}
              </tbody>
            </table>
          </Card>
        )}

        <Card
          title="Score breakdown by customer"
          caption={picked && topRule ? `${picked.customer.name}'s biggest single driver is "${topRule.label}" (+${topRule.points}); scores are compared with the portfolio average.` : 'No customer selected.'}
          summary={picked ? `${picked.customer.name}: urgency ${picked.scores.urgency}, intent ${picked.scores.intent}, impact ${picked.scores.impact}` : 'No data'}
        >
          {picked && (
            <>
              <label className="mt-2 block text-xs font-medium text-slate-600">
                Customer
                <select className="mt-1 block rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800" value={picked.customer.id} onChange={(e) => setPick(e.target.value)}>
                  {analyses.map((a) => <option key={a.customer.id} value={a.customer.id}>{a.customer.name}</option>)}
                </select>
              </label>
              <div className="mt-3"><ScoreBreakdown analysis={picked} averages={avgs} /></div>
            </>
          )}
        </Card>
      </div>
      {can.teamDashboard && <IdeasPanel />}
      {!can.teamDashboard && <p className="text-xs text-slate-500">Team performance is visible to Sales Managers and Execs.</p>}
    </div>
  )
}

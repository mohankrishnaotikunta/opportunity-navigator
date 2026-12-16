import { useEffect, useMemo, useRef, useState } from 'react'
import { ACCEPT, downloadTemplate, kindOf, parseFile } from '../lib/importFile'
import {
  detectMapping, draftFromRow, FIELD_LABEL, FIELDS, findDuplicates, KNOWN_PRODUCTS, planImport, validateRow,
  type Draft, type Field, type Resolution, type Table,
} from '../lib/importMap'
import { DENIED_REASON } from '../lib/permissions'
import { useStore } from '../lib/store'
import { btnPrimary, btnSecondary, Gate, inputCls } from './ui'

/** The Import customers button, disabled with a tooltip for roles that may not import. */
export function ImportButton({ onClick, className = btnSecondary }: { onClick: () => void; className?: string }) {
  const { can } = useStore()
  return (
    <Gate allowed={can.importData} reason={DENIED_REASON.importData}>
      <button type="button" className={className} onClick={onClick}>⬆ Import customers</button>
    </Gate>
  )
}

const STEPS = ['Upload', 'Review and map', 'Confirm'] as const

function Stepper({ step }: { step: number }) {
  return (
    <ol aria-label="Steps" className="flex flex-wrap items-center gap-2 text-sm">
      {STEPS.map((s, i) => (
        <li key={s} aria-current={i === step ? 'step' : undefined} className="flex items-center gap-2">
          <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${i === step ? 'bg-indigo-600 text-white' : i < step ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{i < step ? '✓' : i + 1}</span>
          <span className={i === step ? 'font-semibold text-slate-900' : 'text-slate-600'}>{s}</span>
          {i < STEPS.length - 1 && <span aria-hidden className="mx-1 text-slate-300">›</span>}
        </li>
      ))}
    </ol>
  )
}

function UploadStep({ onTable }: { onTable: (t: Table, name: string) => void }) {
  const [drag, setDrag] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  const take = async (file?: File) => {
    if (!file) return
    setError('')
    if (!kindOf(file.name)) return setError(`"${file.name}" is not a supported file. Use .xlsx, .xls, .csv or .pdf.`)
    setBusy(true)
    try {
      onTable(await parseFile(file), file.name)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This file could not be read.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void take(e.dataTransfer.files[0]) }}
        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center ${drag ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 bg-slate-50'}`}
      >
        <p className="text-lg font-semibold text-slate-900">{busy ? 'Reading the file…' : 'Drag a file here'}</p>
        <p className="mt-1 text-sm text-slate-600">Excel (.xlsx, .xls), CSV or PDF. Everything is read in your browser and nothing is uploaded.</p>
        <button type="button" className={`${btnPrimary} mt-4`} disabled={busy} onClick={() => input.current?.click()}>Choose a file</button>
        <input ref={input} type="file" accept={ACCEPT} className="sr-only" aria-label="Choose a customer file" data-testid="import-file" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <p className="text-sm text-slate-700">
        Not sure how to lay out your file?{' '}
        <button type="button" className="font-semibold text-indigo-700 underline" onClick={() => void downloadTemplate()}>Download template</button>
        {' '}(.xlsx with the columns Customer, Product, Version, Maintenance, Recent Activity, License Count).
      </p>
    </div>
  )
}

export function ImportWizard({ onClose, onImported }: { onClose: () => void; onImported: (message: string, importId: string) => void }) {
  const { customers, importCustomers, can } = useStore()
  const [step, setStep] = useState(0)
  const [fileName, setFileName] = useState('')
  const [table, setTable] = useState<Table | null>(null)
  const [mapping, setMapping] = useState<Record<Field, number>>(() => detectMapping([]))
  const [edits, setEdits] = useState<Record<number, Partial<Draft>>>({})
  const [removed, setRemoved] = useState<Set<number>>(new Set())
  const [choice, setChoice] = useState<Record<number, Resolution>>({})
  const [onlyProblems, setOnlyProblems] = useState(false)
  const [done, setDone] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    box.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  // Rows after the mapping and the user's edits. Removed rows are dropped.
  const live = useMemo(() => {
    if (!table) return []
    return table.rows.map((r, i) => ({ i, draft: { ...draftFromRow(r, mapping), ...edits[i] } as Draft })).filter((x) => !removed.has(x.i))
  }, [table, mapping, edits, removed])
  const drafts = live.map((x) => x.draft)
  const errors = drafts.map(validateRow)
  const dups = findDuplicates(drafts, customers)
  const resolutions = live.map((x, k) => (dups[k] ? choice[x.i] ?? 'skip' : 'new') as Resolution)
  const plan = useMemo(() => planImport({ drafts, resolutions, existing: customers }), [drafts, resolutions, customers]) // eslint-disable-line react-hooks/exhaustive-deps
  const bad = errors.filter((e) => Object.keys(e).length).length
  const dupCount = dups.filter(Boolean).length

  const onTable = (t: Table, name: string) => {
    setTable(t)
    setFileName(name)
    setMapping(detectMapping(t.headers))
    setEdits({}); setRemoved(new Set()); setChoice({})
    setStep(1)
  }
  const setCell = (i: number, f: Field, v: string) => setEdits((e) => ({ ...e, [i]: { ...e[i], [f]: v } }))
  const run = () => {
    const r = importCustomers(fileName, plan)
    if (!r) return
    const bits = [r.added ? `${r.added} customer${r.added === 1 ? '' : 's'} added` : '', r.updated ? `${r.updated} updated` : ''].filter(Boolean).join(', ')
    onImported(`${bits}, ${r.high} ${r.high === 1 ? 'is' : 'are'} High priority`, r.id)
    setDone(true)
    onClose()
  }

  const shown = live.map((x, k) => ({ ...x, k })).filter((x) => !onlyProblems || Object.keys(errors[x.k]).length > 0)
  const nothing = plan.add.length + plan.update.length === 0

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-0 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" data-modal="true" aria-label="Import customers" className="flex h-full w-full max-w-6xl flex-col bg-white shadow-2xl sm:h-auto sm:max-h-[92vh] sm:rounded-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Import customers</h2>
            <div className="mt-2"><Stepper step={step} /></div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close import" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100">✕</button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {!can.importData && <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{DENIED_REASON.importData}</p>}
          {step === 0 && <UploadStep onTable={onTable} />}

          {step === 1 && table && (
            <div className="space-y-4">
              <p className="text-sm text-slate-700">File: <span className="font-semibold">{fileName}</span></p>
              {!table.confident && (
                <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <p className="font-semibold">We could not read this file with confidence.</p>
                  <p>{table.rows.length ? 'Here is what we found. Please check every cell before importing.' : 'We found no customer rows. You can try a different file, or download the template and fill it in.'}</p>
                </div>
              )}
              {table.notes.length > 0 && <ul className="list-disc pl-5 text-sm text-slate-700">{table.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
              <p role="status" className="text-base font-semibold text-slate-900">
                {drafts.length} row{drafts.length === 1 ? '' : 's'} found, {drafts.length - bad} ready, {bad} need fixing
                {dupCount > 0 && <span className="font-normal text-slate-700"> · {dupCount} duplicate{dupCount === 1 ? '' : 's'}</span>}
              </p>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} /> Show only rows that need fixing
              </label>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[980px] text-left text-sm">
                  <caption className="sr-only">Parsed rows. Edit any cell to fix it.</caption>
                  <thead className="bg-slate-50 align-bottom">
                    <tr>
                      <th scope="col" className="w-8 px-2 py-2 text-xs text-slate-500">#</th>
                      {FIELDS.map((f) => (
                        <th key={f} scope="col" className={`px-2 py-2 ${f === 'customer' ? 'min-w-[11rem]' : f === 'activity' ? 'min-w-[13rem]' : f === 'product' ? 'min-w-[9rem]' : ''}`}>
                          <span className="block text-xs font-semibold uppercase tracking-wide text-slate-600">{FIELD_LABEL[f]}</span>
                          <select
                            aria-label={`Source column for ${FIELD_LABEL[f]}`}
                            value={mapping[f]}
                            onChange={(e) => setMapping((m) => ({ ...m, [f]: Number(e.target.value) }))}
                            className="mt-1 w-full rounded border border-slate-300 bg-white px-1 py-1 text-xs font-normal normal-case text-slate-800"
                          >
                            <option value={-1}>Not mapped</option>
                            {table.headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
                          </select>
                        </th>
                      ))}
                      <th scope="col" className="px-2 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600">Duplicate?</th>
                      <th scope="col" className="w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shown.map(({ i, draft, k }) => {
                      const err = errors[k]
                      const dup = dups[k]
                      return (
                        <tr key={i} className={`align-top ${Object.keys(err).length ? 'bg-red-50/60' : ''}`}>
                          <td className="px-2 py-2 text-xs text-slate-500">{i + 1}</td>
                          {FIELDS.map((f) => (
                            <td key={f} className="px-2 py-2">
                              <input
                                aria-label={`${FIELD_LABEL[f]}, row ${i + 1}`}
                                aria-invalid={!!err[f]}
                                list={f === 'product' ? 'products' : f === 'maintenance' ? 'maint' : undefined}
                                value={draft[f]}
                                onChange={(e) => setCell(i, f, e.target.value)}
                                className={`${inputCls} ${err[f] ? 'border-red-500 bg-red-50 text-red-900' : ''}`}
                              />
                              {err[f] && <p className="mt-1 text-xs font-medium text-red-700">{err[f]}</p>}
                            </td>
                          ))}
                          <td className="px-2 py-2">
                            {dup ? (
                              <div>
                                <select aria-label={`What to do with duplicate row ${i + 1}`} value={choice[i] ?? 'skip'} onChange={(e) => setChoice((c) => ({ ...c, [i]: e.target.value as Resolution }))} className="w-full rounded border border-slate-300 bg-white px-1 py-1.5 text-sm text-slate-900">
                                  <option value="skip">Skip</option>
                                  {dup.existingId && <option value="update">Update existing</option>}
                                  <option value="new">Add as new</option>
                                </select>
                                <p className="mt-1 text-xs text-slate-600">{dup.existingId ? 'Already in your customers' : `Same as row ${dup.earlierRow! + 1}`}</p>
                              </div>
                            ) : <span className="text-xs text-slate-500">No</span>}
                          </td>
                          <td className="px-1 py-2">
                            <button type="button" onClick={() => setRemoved((r) => new Set(r).add(i))} aria-label={`Remove row ${i + 1}`} title="Remove this row" className="rounded p-1 text-slate-500 hover:bg-slate-100">✕</button>
                          </td>
                        </tr>
                      )
                    })}
                    {shown.length === 0 && <tr><td colSpan={9} className="px-4 py-6 text-center text-sm text-slate-600">{onlyProblems ? 'No rows need fixing.' : 'No rows to show.'}</td></tr>}
                  </tbody>
                </table>
                <datalist id="products">{KNOWN_PRODUCTS.map((p) => <option key={p} value={p} />)}</datalist>
                <datalist id="maint"><option value="Active" /><option value="Inactive" /></datalist>
              </div>
              {removed.size > 0 && <button type="button" className="text-sm font-medium text-indigo-700 underline" onClick={() => setRemoved(new Set())}>Bring back {removed.size} removed row{removed.size === 1 ? '' : 's'}</button>}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <p className="text-base text-slate-800">Please check what will happen when you import <span className="font-semibold">{fileName}</span>.</p>
              <section aria-labelledby="add-h">
                <h3 id="add-h" className="text-lg font-bold text-slate-900">{plan.add.length} to add</h3>
                {plan.add.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm text-slate-800">{plan.add.map((c) => <li key={c.id}>{c.name} · {c.product} {c.version} · {c.licenses} licenses</li>)}</ul>}
              </section>
              <section aria-labelledby="upd-h">
                <h3 id="upd-h" className="text-lg font-bold text-slate-900">{plan.update.length} to update</h3>
                {plan.update.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-sm text-slate-800">
                    {plan.update.map(({ before, after }) => (
                      <li key={before.id}>{before.name} ({before.product}): {FIELDS.filter((f) => String(before[fieldKey(f)]) !== String(after[fieldKey(f)])).map((f) => `${FIELD_LABEL[f]} ${String(before[fieldKey(f)]) || 'empty'} → ${String(after[fieldKey(f)]) || 'empty'}`).join('; ')}</li>
                    ))}
                  </ul>
                )}
              </section>
              <p className="text-sm text-slate-700">
                Left out: {plan.skipped} skipped duplicate{plan.skipped === 1 ? '' : 's'}, {plan.invalid} row{plan.invalid === 1 ? '' : 's'} that still need fixing{plan.unchanged ? `, ${plan.unchanged} with no changes` : ''}.
                Added customers are assigned to you and scored with the normal scoring. You can undo the import afterwards.
              </p>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-3">
          <button type="button" className={btnSecondary} onClick={() => (step === 0 ? onClose() : setStep(step - 1))}>{step === 0 ? 'Cancel' : 'Back'}</button>
          {step === 1 && nothing && drafts.length > 0 && <p className="text-sm text-slate-700">Nothing to import yet. Fix the rows marked red, or choose Update existing or Add as new for duplicates.</p>}
          {step === 1 && <button type="button" className={btnPrimary} disabled={nothing} onClick={() => setStep(2)}>Continue ({plan.add.length + plan.update.length} to import)</button>}
          {step === 2 && (
            <Gate allowed={can.importData} reason={DENIED_REASON.importData}>
              <button type="button" className={btnPrimary} disabled={nothing || done} onClick={run}>Import {plan.add.length + plan.update.length} customer{plan.add.length + plan.update.length === 1 ? '' : 's'}</button>
            </Gate>
          )}
        </footer>
      </div>
    </div>
  )
}

const fieldKey = (f: Field) => (({ customer: 'name', product: 'product', version: 'version', maintenance: 'maintenance', activity: 'recentActivity', licenses: 'licenses' }) as const)[f]

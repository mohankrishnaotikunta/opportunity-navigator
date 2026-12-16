import { useRef, useState } from 'react'
import { ACCEPT, downloadTemplate, parseFile } from '../lib/importFile'
import { detectMapping, draftFromRow, planImport, type Draft, type Resolution } from '../lib/importMap'
import { DENIED_REASON } from '../lib/permissions'
import { useStore } from '../lib/store'
import { btnSecondary, Gate } from './ui'

/**
 * One button. Pick a file, and the customers load straight away: same name and product updates the
 * existing customer, anything else is added. Rows that cannot be read are counted, not fixed here.
 */
export function UploadCustomers({ onResult }: { onResult: (message: string) => void }) {
  const { customers, importCustomers, can } = useStore()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const load = async (file: File) => {
    setBusy(true)
    try {
      const table = await parseFile(file)
      const mapping = detectMapping(table.headers)
      const drafts: Draft[] = table.rows.map((r) => draftFromRow(r, mapping))
      const plan = planImport({ drafts, resolutions: drafts.map(() => 'update' as Resolution), existing: customers })
      const skipped = plan.invalid + plan.skipped
      const done = importCustomers(file.name, plan)
      if (!done) {
        onResult(`No customers could be read from ${file.name}.${skipped ? ` ${skipped} row${skipped === 1 ? '' : 's'} skipped.` : ''}`)
        return
      }
      const parts = [`${done.loaded} customer${done.loaded === 1 ? '' : 's'} loaded, ${done.high} ${done.high === 1 ? 'is' : 'are'} High priority`]
      if (skipped) parts.push(`${skipped} row${skipped === 1 ? '' : 's'} skipped`)
      onResult(parts.join(', '))
    } catch (e) {
      onResult(`Could not read ${file.name}: ${e instanceof Error ? e.message : 'unknown problem'}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Gate allowed={can.importData} reason={DENIED_REASON.importData}>
        <button type="button" className={btnSecondary} disabled={busy} onClick={() => input.current?.click()}>⬆ {busy ? 'Reading…' : 'Upload customers'}</button>
      </Gate>
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label="Customer file" data-testid="upload-file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void load(f) }} />
      <button type="button" className="text-sm font-medium text-indigo-700 underline" onClick={() => void downloadTemplate()}>Download template</button>
    </div>
  )
}

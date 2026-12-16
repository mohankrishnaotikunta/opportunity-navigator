import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { tableFromPdf } from './importFile'
import {
  changedFields, detectMapping, draftFromRow, emptyDraft, fieldForHeader, findDuplicates, makeId, parseLicenses, planImport,
  tableFromMatrix, toCustomer, validateRow, type Draft,
} from './importMap'
import { splitCells, tableFromPdfItems, tableFromTextLines, toLines, type PdfItem } from './importPdf'
import { SEED_CUSTOMERS } from './seed'

const draft = (o: Partial<Draft> = {}): Draft => ({ customer: 'Acme', product: 'TOP Server', version: 'V6', maintenance: 'Active', activity: '', licenses: '5', ...o })

describe('header mapping', () => {
  it('matches names case-insensitively, with synonyms and odd punctuation', () => {
    expect(fieldForHeader('Customer')).toBe('customer')
    expect(fieldForHeader('  COMPANY name ')).toBe('customer')
    expect(fieldForHeader('Recent Activity')).toBe('activity')
    expect(fieldForHeader('License Count')).toBe('licenses')
    expect(fieldForHeader('# of licences')).toBeNull()
    expect(fieldForHeader('Seats')).toBe('licenses')
    expect(fieldForHeader('Favourite colour')).toBeNull()
  })
  it('maps each field to one source column, even when columns are shuffled', () => {
    const m = detectMapping(['Qty', 'Account', 'Maintenance Status', 'Product Version', 'Product', 'Notes', 'Ignore me'])
    expect(m).toEqual({ licenses: 0, customer: 1, maintenance: 2, version: 3, product: 4, activity: 5 })
  })
  it('leaves unknown fields unmapped', () => {
    expect(detectMapping(['Name', 'Product']).licenses).toBe(-1)
  })
  it('finds the header row below a title, and pads short rows', () => {
    const t = tableFromMatrix([['Customer report'], [], ['Customer', 'Product', 'Version', 'Maintenance', 'Recent Activity', 'License Count'], ['A', 'TOP Server', 'V5'], ['', '', '', '', '', '']])
    expect(t.headers[0]).toBe('Customer')
    expect(t.rows).toEqual([['A', 'TOP Server', 'V5', '', '', '']])
    expect(tableFromMatrix([]).notes[0]).toMatch(/no data/)
    expect(tableFromMatrix([['x', 'y'], ['1', '2']]).notes[0]).toMatch(/No column headers/)
  })
})

describe('row validation', () => {
  it('accepts a good row', () => expect(validateRow(draft())).toEqual({}))
  it('flags each kind of problem with a message', () => {
    expect(validateRow(draft({ customer: ' ' })).customer).toMatch(/missing/)
    expect(validateRow(draft({ product: '' })).product).toMatch(/missing/)
    expect(validateRow(draft({ product: 'Kepware' })).product).toMatch(/Unknown product "Kepware"/)
    expect(validateRow(draft({ licenses: 'twelve' })).licenses).toMatch(/whole number/)
    expect(validateRow(draft({ licenses: '' })).licenses).toMatch(/missing/)
    expect(validateRow(draft({ maintenance: 'Expired' })).maintenance).toMatch(/Active or Inactive/)
    expect(validateRow(draft({ version: '' })).version).toMatch(/missing/)
  })
  it('is forgiving about case and thousands separators', () => {
    expect(validateRow(draft({ product: 'top server', maintenance: 'inactive', licenses: '1,200' }))).toEqual({})
    expect(parseLicenses('1,200')).toBe(1200)
    expect(parseLicenses('1.5')).toBeNull()
    expect(parseLicenses('-3')).toBeNull()
  })
  it('never invents data: unmapped columns stay empty and get flagged', () => {
    const d = draftFromRow(['Acme', 'TOP Server'], { customer: 0, product: 1, version: -1, maintenance: -1, activity: -1, licenses: 5 })
    expect(d).toEqual({ ...emptyDraft(), customer: 'Acme', product: 'TOP Server' })
    expect(Object.keys(validateRow(d)).sort()).toEqual(['licenses', 'maintenance', 'version'])
  })
  it('builds a customer with the canonical product and maintenance', () => {
    expect(toCustomer(draft({ product: 'opc router', maintenance: 'INACTIVE', licenses: '1,000' }), 'x')).toEqual({
      id: 'x', name: 'Acme', product: 'OPC Router', version: 'V6', maintenance: 'Inactive', recentActivity: '', licenses: 1000,
    })
  })
})

describe('duplicates', () => {
  const existing = SEED_CUSTOMERS
  it('matches on customer plus product, ignoring case and spacing', () => {
    const d = findDuplicates([draft({ customer: ' atlas  MANUFACTURING', product: 'top server' }), draft({ customer: 'Atlas Manufacturing', product: 'OPC Router' })], existing)
    expect(d[0]).toEqual({ existingId: 'atlas' })
    expect(d[1]).toBeNull() // same customer, different product: not a duplicate
  })
  it('finds repeats inside the file', () => {
    expect(findDuplicates([draft(), draft(), draft({ customer: 'Other' })], [])).toEqual([null, { earlierRow: 0 }, null])
  })
  it('lists the fields that differ', () => {
    const before = existing[0]
    expect(changedFields(before, { ...before, licenses: 99, version: 'V7' })).toEqual(['version', 'licenses'])
  })
  it('makes unique ids', () => {
    expect(makeId('Atlas Manufacturing', 'OPC Router', new Set(['atlas-manufacturing']))).toBe('atlas-manufacturing-opc-router')
    expect(makeId('A', 'OPC Router', new Set(['a', 'a-opc-router']))).toBe('a-opc-router-2')
  })
})

describe('import plan', () => {
  const dup = draft({ customer: 'Atlas Manufacturing', licenses: '20' })
  const good = draft({ customer: 'Newco' })
  const bad = draft({ customer: 'Badco', licenses: 'x' })
  const run = (res: ('skip' | 'update' | 'new')[]) => planImport({ drafts: [good, bad, dup], resolutions: res, existing: SEED_CUSTOMERS })
  it('adds ready rows, leaves out bad rows, and skips duplicates by default', () => {
    const p = run([])
    expect(p.add.map((c) => c.name)).toEqual(['Newco'])
    expect(p).toMatchObject({ invalid: 1, skipped: 1, update: [] })
  })
  it('updates the existing customer', () => {
    const p = run(['new', 'new', 'update'])
    expect(p.update).toHaveLength(1)
    expect(p.update[0].after).toMatchObject({ id: 'atlas', licenses: 20, version: 'V6' })
    expect(p.update[0].before.licenses).toBe(12)
  })
  it('adds a duplicate as a new customer with its own id', () => {
    const p = run(['new', 'new', 'new'])
    expect(p.add.map((c) => c.id)).toEqual(['newco', 'atlas-manufacturing'])
  })
  it('keeps the existing name when only the case differs', () => {
    const p = planImport({ drafts: [draft({ customer: 'atlas manufacturing', licenses: '20' })], resolutions: ['update'], existing: SEED_CUSTOMERS })
    expect(p.update[0].after.name).toBe('Atlas Manufacturing')
    expect(changedFields(p.update[0].before, p.update[0].after)).not.toContain('customer')
  })
  it('counts an update with no changes as unchanged', () => {
    const same = draft({ customer: 'Atlas Manufacturing', product: 'TOP Server', version: 'V5', maintenance: 'Inactive', activity: 'Visited upgrade page yesterday', licenses: '12' })
    expect(planImport({ drafts: [same], resolutions: ['update'], existing: SEED_CUSTOMERS })).toMatchObject({ unchanged: 1, update: [], add: [] })
  })
  it('does not add a repeat inside the file twice', () => {
    expect(planImport({ drafts: [good, good], resolutions: [], existing: [] }).add).toHaveLength(1)
  })
})

describe('Excel and CSV', () => {
  const book = (rows: string[][], bookType: 'xlsx' | 'csv') => {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'S')
    return XLSX.read(XLSX.write(wb, { type: 'array', bookType }), { type: 'array' })
  }
  it('round-trips through SheetJS', () => {
    for (const type of ['xlsx', 'csv'] as const) {
      const wb = book([['Customer', 'Product', 'Version', 'Maintenance', 'Recent Activity', 'License Count'], ['A', 'TOP Server', 'V5', 'Active', 'x, y', '3']], type)
      const t = tableFromMatrix(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }))
      expect(t.rows).toEqual([['A', 'TOP Server', 'V5', 'Active', 'x, y', '3']])
    }
  })
})

describe('PDF text', () => {
  const it0 = (str: string, x: number, y: number, w = str.length * 5): PdfItem => ({ str, x, y, w })
  it('groups items into lines by height', () => {
    const lines = toLines([it0('b', 50, 100.5), it0('a', 10, 100), it0('c', 10, 80)])
    expect(lines.map((l) => l.items.map((i) => i.str))).toEqual([['a', 'b'], ['c']])
  })
  it('splits plain lines on tabs and runs of spaces', () => {
    expect(splitCells('Acme  TOP Server\tV5   Active')).toEqual(['Acme', 'TOP Server', 'V5', 'Active'])
  })
  it('merges a wrapped activity line, whichever side of the row it sits on', () => {
    const header = [it0('Customer', 50, 700), it0('Product', 150, 700), it0('Version', 230, 700), it0('Maintenance', 290, 700), it0('Recent Activity', 360, 700), it0('License Count', 500, 700)]
    const row = (name: string, y: number, activity: string) => [it0(name, 50, y), it0('TOP Server', 150, y), it0('V5', 230, y), it0('Active', 290, y), it0(activity, 360, y), it0('7', 550, y)]
    const t = tableFromPdfItems([[...header, ...row('One', 670, 'Visited upgrade page'), ...row('Two', 640, ''), it0('Downloaded a trial', 360, 646), it0('of another product', 360, 633), ...row('Three', 610, 'Nothing'), it0('Notes here', 50, 560)]])
    expect(t.rows.map((r) => [r[0], r[4]])).toEqual([['One', 'Visited upgrade page'], ['Two', 'Downloaded a trial of another product'], ['Three', 'Nothing']])
    expect(t.confident).toBe(true)
  })
  it('falls back to guessing from text lines, and says it is not confident', () => {
    const t = tableFromTextLines(['Some title', 'Acme   TOP Server   V5   Active   Visited upgrade page   12', 'yesterday', 'Beta  OPC Router  V5.7  Inactive  None  4'])
    expect(t.confident).toBe(false)
    expect(t.rows).toEqual([['Acme', 'TOP Server', 'V5', 'Active', 'Visited upgrade page yesterday', '12'], ['Beta', 'OPC Router', 'V5.7', 'Inactive', 'None', '4']])
    expect(t.notes[0]).toMatch(/guess/)
  })
  it('reports plainly when nothing can be read', () => {
    const t = tableFromPdfItems([[it0('Just a paragraph of text', 50, 700)]])
    expect(t.rows).toEqual([])
    expect(t.notes.join(' ')).toMatch(/No customer rows/)
  })
})

describe('the Software Toolbox PDF', () => {
  it('yields the 7 customers, exactly as in the seed data', async () => {
    const data = new Uint8Array(fs.readFileSync('docs/Software_Toolbox_GTM_Engineering_Challenge.pdf'))
    const table = await tableFromPdf(data, { getDocument: (src) => getDocument({ ...src, useSystemFonts: true }) as never })
    expect(table.confident).toBe(true)
    expect(table.rows).toHaveLength(7)
    const mapping = detectMapping(table.headers)
    const drafts = table.rows.map((r) => draftFromRow(r, mapping))
    expect(drafts.every((d) => Object.keys(validateRow(d)).length === 0)).toBe(true)
    const got = drafts.map((d) => toCustomer(d, 'x'))
    expect(got.map(({ id: _id, ...c }) => c)).toEqual(SEED_CUSTOMERS.map(({ id: _id, ...c }) => c))
  })
})

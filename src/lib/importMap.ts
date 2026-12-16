import type { Customer, Maintenance, Product } from './types'

/** The six columns of the customer data. */
export const FIELDS = ['customer', 'product', 'version', 'maintenance', 'activity', 'licenses'] as const
export type Field = (typeof FIELDS)[number]

export const FIELD_LABEL: Record<Field, string> = {
  customer: 'Customer',
  product: 'Product',
  version: 'Version',
  maintenance: 'Maintenance',
  activity: 'Recent Activity',
  licenses: 'License Count',
}

export const KNOWN_PRODUCTS: Product[] = ['TOP Server', 'OPC Router', 'OPC Data Logger']

/** Header synonyms, compared after lower-casing and dropping everything but letters and digits. */
const SYNONYMS: Record<Field, string[]> = {
  customer: ['customer', 'customername', 'company', 'companyname', 'account', 'accountname', 'client', 'organization', 'organisation', 'name'],
  product: ['product', 'productname', 'software', 'sku', 'productline'],
  version: ['version', 'productversion', 'ver', 'release', 'currentversion'],
  maintenance: ['maintenance', 'maintenancestatus', 'maintenanceactive', 'support', 'supportstatus', 'supportplan', 'swa', 'licensemaintenance'],
  activity: ['recentactivity', 'activity', 'lastactivity', 'latestactivity', 'recentevents', 'signals', 'notes', 'engagement'],
  licenses: ['licensecount', 'licenses', 'licences', 'licensecnt', 'numberoflicenses', 'seats', 'qty', 'quantity', 'count', 'licensesqty', 'nooflicenses'],
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Which field a header names, or null. */
export function fieldForHeader(header: string): Field | null {
  const h = norm(header)
  if (!h) return null
  for (const f of FIELDS) if (SYNONYMS[f].includes(h)) return f
  return null
}

/** For each field, the index of the source column it should read, or -1. A column is used at most once. */
export function detectMapping(headers: string[]): Record<Field, number> {
  const out = Object.fromEntries(FIELDS.map((f) => [f, -1])) as Record<Field, number>
  headers.forEach((h, i) => {
    const f = fieldForHeader(h)
    if (f && out[f] === -1) out[f] = i
  })
  return out
}

/** How many headers in a row are recognised. */
export const headerScore = (cells: string[]) => new Set(cells.map(fieldForHeader).filter(Boolean)).size

export interface Table {
  headers: string[]
  rows: string[][]
  /** False when the source was a PDF (or similar) we could only read approximately. */
  confident: boolean
  notes: string[]
}

/** Spreadsheet rows (array of arrays) to a table. The header row is the first one with two or more known headers, else the first non-empty row. */
export function tableFromMatrix(matrix: unknown[][]): Table {
  const text = matrix.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c).trim())))
  const nonEmpty = text.map((r, i) => ({ r, i })).filter(({ r }) => r.some(Boolean))
  if (nonEmpty.length === 0) return { headers: [], rows: [], confident: true, notes: ['The file has no data.'] }
  const best = nonEmpty.find(({ r }) => headerScore(r) >= 2) ?? nonEmpty[0]
  const width = Math.max(...nonEmpty.map(({ r }) => r.length))
  const pad = (r: string[]) => [...r, ...Array(Math.max(0, width - r.length)).fill('')]
  const rows = nonEmpty.filter(({ i }) => i > best.i).map(({ r }) => pad(r))
  const notes: string[] = []
  if (headerScore(best.r) < 2) notes.push('No column headers were recognised, so please check the column mapping below.')
  return { headers: pad(best.r), rows, confident: true, notes }
}

// ---------- values ----------
export const normalizeProduct = (s: string): Product | null => {
  const n = norm(s)
  return KNOWN_PRODUCTS.find((p) => norm(p) === n) ?? null
}
export const normalizeMaintenance = (s: string): Maintenance | null => {
  const n = s.trim().toLowerCase()
  return n === 'active' ? 'Active' : n === 'inactive' ? 'Inactive' : null
}
/** A whole number of licenses, or null. Accepts "1,200". */
export function parseLicenses(s: string): number | null {
  const t = s.trim().replace(/,/g, '')
  if (!/^\d+$/.test(t)) return null
  return Number(t)
}

export type Draft = Record<Field, string>
export type RowErrors = Partial<Record<Field, string>>

export const emptyDraft = (): Draft => ({ customer: '', product: '', version: '', maintenance: '', activity: '', licenses: '' })

/** Problems with one row, keyed by field, in plain words. Empty object means the row is ready. */
export function validateRow(d: Draft): RowErrors {
  const e: RowErrors = {}
  if (!d.customer.trim()) e.customer = 'Customer name is missing'
  if (!d.product.trim()) e.product = 'Product is missing'
  else if (!normalizeProduct(d.product)) e.product = `Unknown product "${d.product.trim()}". Use ${KNOWN_PRODUCTS.join(', ')}`
  if (!d.version.trim()) e.version = 'Version is missing'
  if (!d.maintenance.trim()) e.maintenance = 'Maintenance is missing. Use Active or Inactive'
  else if (!normalizeMaintenance(d.maintenance)) e.maintenance = `Maintenance must be Active or Inactive, not "${d.maintenance.trim()}"`
  if (!d.licenses.trim()) e.licenses = 'License count is missing'
  else if (parseLicenses(d.licenses) === null) e.licenses = `License count must be a whole number, not "${d.licenses.trim()}"`
  return e
}

/** Reads one table row through the mapping. Unmapped or missing cells stay empty. */
export const draftFromRow = (row: string[], mapping: Record<Field, number>): Draft => {
  const d = emptyDraft()
  for (const f of FIELDS) d[f] = mapping[f] >= 0 ? (row[mapping[f]] ?? '').trim() : ''
  return d
}

/** A valid draft as a Customer. Call only when validateRow returns no errors. */
export function toCustomer(d: Draft, id: string): Customer {
  return {
    id,
    name: d.customer.trim(),
    product: normalizeProduct(d.product)!,
    version: d.version.trim(),
    maintenance: normalizeMaintenance(d.maintenance)!,
    recentActivity: d.activity.trim(),
    licenses: parseLicenses(d.licenses)!,
  }
}

// ---------- duplicates ----------
export const customerKey = (name: string, product: string) => `${name.trim().toLowerCase().replace(/\s+/g, ' ')}|${norm(normalizeProduct(product) ?? product)}`

export type Resolution = 'skip' | 'update' | 'new'

export interface Duplicate {
  /** Existing customer with the same name and product. */
  existingId?: string
  /** Earlier row of the same file with the same name and product. */
  earlierRow?: number
}

/** Duplicates by customer plus product, against current customers first and then earlier rows of the file. */
export function findDuplicates(drafts: Draft[], existing: Customer[]): (Duplicate | null)[] {
  const byKey = new Map(existing.map((c) => [customerKey(c.name, c.product), c.id]))
  const seen = new Map<string, number>()
  return drafts.map((d, i) => {
    if (!d.customer.trim() || !d.product.trim()) return null
    const k = customerKey(d.customer, d.product)
    const id = byKey.get(k)
    if (id) return { existingId: id }
    const prev = seen.get(k)
    if (prev !== undefined) return { earlierRow: prev }
    seen.set(k, i)
    return null
  })
}

export const FIELD_OF_CUSTOMER: Record<Field, keyof Customer> = {
  customer: 'name', product: 'product', version: 'version', maintenance: 'maintenance', activity: 'recentActivity', licenses: 'licenses',
}

/** Which fields differ between an existing customer and an incoming one. */
export function changedFields(before: Customer, after: Customer): Field[] {
  return FIELDS.filter((f) => before[FIELD_OF_CUSTOMER[f]] !== after[FIELD_OF_CUSTOMER[f]])
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** A unique id for a new customer. */
export function makeId(name: string, product: string, taken: Set<string>): string {
  const base = slug(name) || 'customer'
  for (const candidate of [base, `${base}-${slug(product)}`]) if (!taken.has(candidate)) return candidate
  let n = 2
  while (taken.has(`${base}-${slug(product)}-${n}`)) n++
  return `${base}-${slug(product)}-${n}`
}

export interface PlanInput {
  drafts: Draft[]
  resolutions: Resolution[]
  existing: Customer[]
}
export interface ImportPlan {
  add: Customer[]
  update: { before: Customer; after: Customer }[]
  /** Rows left out because they need fixing. */
  invalid: number
  /** Rows left out because the user chose Skip. */
  skipped: number
  /** Rows that need no change when updated. */
  unchanged: number
  /** Every customer the file loads, as it will be: added, updated or already identical. */
  loaded: Customer[]
}

/** What the import would do. Rows with problems are never imported. */
export function planImport({ drafts, resolutions, existing }: PlanInput): ImportPlan {
  const dups = findDuplicates(drafts, existing)
  const taken = new Set(existing.map((c) => c.id))
  const plan: ImportPlan = { add: [], update: [], invalid: 0, skipped: 0, unchanged: 0, loaded: [] }
  const byId = new Map(existing.map((c) => [c.id, c]))
  drafts.forEach((d, i) => {
    if (Object.keys(validateRow(d)).length) { plan.invalid++; return }
    const dup = dups[i]
    const choice: Resolution = dup ? resolutions[i] ?? 'skip' : 'new'
    if (choice === 'skip') { plan.skipped++; return }
    if (choice === 'update' && dup?.existingId) {
      const before = byId.get(dup.existingId)!
      const after = toCustomer(d, before.id)
      after.name = before.name // the match ignores case and spacing, so keep the name as it is
      if (changedFields(before, after).length === 0) plan.unchanged++
      else plan.update.push({ before, after })
      plan.loaded.push(after)
      return
    }
    // "update" on a repeat inside the file has nothing to update, so it adds nothing
    if (choice === 'update') { plan.skipped++; return }
    const id = makeId(d.customer, d.product, taken)
    taken.add(id)
    plan.add.push(toCustomer(d, id))
    plan.loaded.push(plan.add[plan.add.length - 1])
  })
  return plan
}

import { FIELDS, fieldForHeader, headerScore, type Field, type Table } from './importMap'

/** One piece of text from a PDF page, as pdf.js reports it. y grows upwards. */
export interface PdfItem {
  str: string
  x: number
  y: number
  w: number
}

interface Line {
  y: number
  items: PdfItem[]
}

/** Groups items into visual lines, top to bottom, each left to right. */
export function toLines(items: PdfItem[], tol = 3): Line[] {
  const lines: Line[] = []
  for (const it of [...items].filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const last = lines[lines.length - 1]
    if (last && Math.abs(last.y - it.y) <= tol) last.items.push(it)
    else lines.push({ y: it.y, items: [it] })
  }
  for (const l of lines) l.items.sort((a, b) => a.x - b.x)
  return lines
}

/** Joins the items of one cell. Pieces that touch ("fi" + "cial") join without a space. */
function joinItems(items: PdfItem[]): string {
  let out = ''
  let prevEnd = -Infinity
  for (const it of items) {
    const gap = it.x - prevEnd
    out += out && gap > 1.5 ? ` ${it.str.trim()}` : it.str.trim()
    prevEnd = it.x + it.w
  }
  return out.trim()
}

const MIN_CELLS = 3 // a line with at least this many filled columns anchors a record

interface Parsed {
  y: number
  texts: string[]
  filled: number
}

/**
 * Reads a table out of positioned PDF text. The header line gives the column positions; every later item
 * goes to the column it sits under. Lines with at least three filled columns are records. A line with fewer
 * is the wrapped part of the nearest record (a two-line Recent Activity is centred on its row, so its first
 * line can sit above the rest). Reading stops at the first line that is too far from any record.
 */
export function tableFromPdfItems(pages: PdfItem[][]): Table {
  const notes: string[] = []
  let headers: string[] | null = null
  let colX: number[] = []
  const rows: string[][] = []
  let done = false

  for (const items of pages) {
    if (done) break
    const parsed: Parsed[] = []
    let seenHeaderHere = false
    for (const line of toLines(items)) {
      const cellsText = line.items.map((i) => i.str.trim())
      if (headerScore(cellsText) >= 3) {
        if (!headers) { headers = cellsText; colX = line.items.map((i) => i.x) }
        seenHeaderHere = true
        parsed.length = 0 // everything above the header is not table
        continue
      }
      if (!headers || (!seenHeaderHere && pages[0] === items)) continue
      const cells: PdfItem[][] = colX.map(() => [])
      for (const it of line.items) {
        let c = 0
        colX.forEach((x, i) => { if (it.x >= x - 8) c = i })
        cells[c].push(it)
      }
      const texts = cells.map(joinItems)
      parsed.push({ y: line.y, texts, filled: texts.filter(Boolean).length })
    }
    const anchors = parsed.filter((p) => p.filled >= MIN_CELLS)
    if (anchors.length === 0) continue
    const gaps = anchors.slice(1).map((a, i) => anchors[i].y - a.y).sort((x, y) => x - y)
    const reach = Math.max(14, (gaps.length ? gaps[Math.floor(gaps.length / 2)] : 30) * 0.6)

    const groups = new Map<Parsed, Parsed[]>(anchors.map((a) => [a, [a]]))
    for (const p of parsed) {
      if (p.filled >= MIN_CELLS) continue
      const nearest = anchors.reduce((best, a) => (Math.abs(a.y - p.y) < Math.abs(best.y - p.y) ? a : best))
      if (Math.abs(nearest.y - p.y) > reach) {
        // Everything from here on is not part of the table. Keep only records above this line.
        for (const a of anchors) if (a.y < p.y) groups.delete(a)
        done = true
        break
      }
      groups.get(nearest)!.push(p)
    }
    for (const [, lines] of groups) {
      const merged = colX.map(() => '')
      for (const l of [...lines].sort((a, b) => b.y - a.y)) l.texts.forEach((t, i) => { if (t) merged[i] = merged[i] ? `${merged[i]} ${t}` : t })
      if (lines.length > 1) notes.push(`Joined a wrapped line into the row for ${merged[0] || 'a customer'}.`)
      rows.push(merged)
    }
  }
  if (!headers) return fallbackFromLines(pages, notes)
  if (rows.length === 0) notes.push('A header row was found but no data rows under it.')
  return { headers, rows, confident: rows.length > 0, notes }
}

// ---------- plain text fallback ----------
/** Splits a text line on tabs or runs of 2+ spaces. */
export const splitCells = (line: string) => line.split(/\t| {2,}/).map((c) => c.trim()).filter(Boolean)

/**
 * For PDFs with no recognisable header: split each line into cells and keep lines with the full six cells.
 * A short line right after a row is treated as the wrapped end of its Recent Activity. Never confident.
 */
export function tableFromTextLines(lines: string[]): Table {
  const width = FIELDS.length
  const rows: string[][] = []
  let headers: string[] | null = null
  for (const raw of lines) {
    const cells = splitCells(raw)
    if (cells.length === 0) continue
    if (!headers && headerScore(cells) >= 3) { headers = cells; continue }
    if (cells.length >= width) rows.push(cells.slice(0, width))
    else if (rows.length && cells.length <= 2 && !/^\d+$/.test(cells[0])) {
      const last = rows[rows.length - 1]
      last[4] = `${last[4]} ${cells.join(' ')}`.trim()
    }
  }
  return {
    headers: headers ?? FIELDS.map((f) => FIELD_HEADER[f]),
    rows,
    confident: false,
    notes: ['No table header was found in the PDF, so the columns below are a guess based on spacing. Please check every cell.'],
  }
}
const FIELD_HEADER: Record<Field, string> = { customer: 'Customer', product: 'Product', version: 'Version', maintenance: 'Maintenance', activity: 'Recent Activity', licenses: 'License Count' }

function fallbackFromLines(pages: PdfItem[][], notes: string[]): Table {
  const lines = pages.flatMap((items) =>
    toLines(items).map((l) => {
      let out = ''
      let end = -Infinity
      for (const it of l.items) {
        const gap = it.x - end
        out += out ? (gap > 6 ? '  ' : gap > 1.5 ? ' ' : '') + it.str.trim() : it.str.trim()
        end = it.x + it.w
      }
      return out
    }),
  )
  const t = tableFromTextLines(lines)
  t.notes.unshift(...notes)
  if (t.rows.length === 0) t.notes.push('No customer rows could be found in this PDF.')
  return t
}

export { fieldForHeader }

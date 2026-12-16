import { type Table, tableFromMatrix, FIELDS, FIELD_LABEL } from './importMap'
import { tableFromPdfItems, type PdfItem } from './importPdf'

export const ACCEPT = '.xlsx,.xls,.csv,.pdf'
export const MAX_BYTES = 10 * 1024 * 1024

export type Kind = 'excel' | 'csv' | 'pdf'
export const kindOf = (name: string): Kind | null => {
  const ext = name.toLowerCase().split('.').pop() ?? ''
  return ext === 'xlsx' || ext === 'xls' ? 'excel' : ext === 'csv' ? 'csv' : ext === 'pdf' ? 'pdf' : null
}

/** The slice of the pdf.js API used here, so tests can pass in the Node build. */
interface PdfLib {
  getDocument: (src: { data: Uint8Array }) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: unknown[] }> }> }> }
}

export async function pdfPages(data: Uint8Array, lib: PdfLib): Promise<PdfItem[][]> {
  const doc = await lib.getDocument({ data }).promise
  const pages: PdfItem[][] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent()
    pages.push(
      content.items.flatMap((raw) => {
        const it = raw as { str?: string; transform?: number[]; width?: number }
        return typeof it.str === 'string' && it.transform ? [{ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width ?? 0 }] : []
      }),
    )
  }
  return pages
}

export async function tableFromPdf(data: Uint8Array, lib: PdfLib): Promise<Table> {
  return tableFromPdfItems(await pdfPages(data, lib))
}

/** Reads a file in the browser. Excel and CSV through SheetJS, PDF through pdf.js. Both load only when needed. */
export async function parseFile(file: File): Promise<Table> {
  const kind = kindOf(file.name)
  if (!kind) throw new Error('This file type is not supported. Use .xlsx, .xls, .csv or .pdf.')
  if (file.size > MAX_BYTES) throw new Error('This file is larger than 10 MB. Please split it into smaller files.')
  const buf = await file.arrayBuffer()
  if (kind === 'pdf') {
    const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    return tableFromPdf(new Uint8Array(buf), pdfjs as unknown as PdfLib)
  }
  const XLSX = await import('xlsx')
  const wb = XLSX.read(buf, { type: 'array' })
  const sheet = wb.Sheets[wb.SheetNames[0]]
  if (!sheet) throw new Error('The workbook has no sheets.')
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' })
  const table = tableFromMatrix(matrix)
  if (wb.SheetNames.length > 1) table.notes.push(`Only the first sheet ("${wb.SheetNames[0]}") was read.`)
  return table
}

/** Builds the sample .xlsx for download: the six columns plus a sheet explaining the allowed values. */
export async function downloadTemplate() {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const sheet = XLSX.utils.aoa_to_sheet([FIELDS.map((f) => FIELD_LABEL[f])])
  sheet['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 10 }, { wch: 14 }, { wch: 34 }, { wch: 14 }]
  XLSX.utils.book_append_sheet(wb, sheet, 'Customers')
  const help = XLSX.utils.aoa_to_sheet([
    ['Column', 'What to enter'],
    ['Customer', 'The customer or company name'],
    ['Product', 'TOP Server, OPC Router or OPC Data Logger'],
    ['Version', 'For example V5 or V5.7'],
    ['Maintenance', 'Active or Inactive'],
    ['Recent Activity', 'What the customer did recently, for example "Visited upgrade page yesterday". Optional.'],
    ['License Count', 'A whole number'],
  ])
  help['!cols'] = [{ wch: 18 }, { wch: 80 }]
  XLSX.utils.book_append_sheet(wb, help, 'How to fill this in')
  XLSX.writeFile(wb, 'customer-import-template.xlsx')
}

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { INSTANT_QUOTE_URL } from '../lib/constants'
import { emailDraft } from '../lib/copy'
import { DENIED_REASON } from '../lib/permissions'
import { useStore, type Row } from '../lib/store'
import { btnPrimary, btnSecondary, Gate, inputCls } from './ui'

/** Product line shown on the button. The reference image pairs TOP Server with Cogent Datahub. */
const quoteLabel = (product: string) => (product === 'TOP Server' ? 'TOP Server / Cogent Datahub' : product)

const quoteFormText = (row: Row) => { const c = row.analysis.customer; return `${c.product}, ${c.version}, ${c.licenses} licenses` }

export function QuoteButton({ row, compact = false }: { row: Row; compact?: boolean }) {
  const { logAction, can } = useStore()
  const c = row.analysis.customer

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Gate allowed={can.log} reason={DENIED_REASON.log}>
        <a
          className="instant-quote"
          href={INSTANT_QUOTE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => logAction(c.id, 'Quote opened', 'Opened the Instant Quote form.')}
          aria-label={`Instant Quote for ${quoteLabel(c.product)}, opens in a new tab`}
        >
          <span className="iq-top">{quoteLabel(c.product)}</span>
          <span className="iq-bottom">Instant Quote</span>
        </a>
      </Gate>
      {!compact && <QuoteCopy row={row} />}
    </div>
  )
}

/** The text to paste into the Instant Quote form. */
export function QuoteCopy({ row }: { row: Row }) {
  const formText = quoteFormText(row)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formText)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard blocked: the text is visible and selectable */
    }
  }
  return (
    <div>
      <div className="min-w-0 text-xs text-slate-600">
        <span className="font-semibold text-slate-700">Copy for the quote form:</span>
        <div className="mt-1 flex items-center gap-2">
          <code className="rounded bg-slate-100 px-2 py-1 text-slate-800">{formText}</code>
          <button type="button" onClick={copy} className="rounded-md border border-slate-300 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50">
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function EmailModal({ row, onClose }: { row: Row; onClose: () => void }) {
  const { user, logAction } = useStore()
  const draft = emailDraft(row.analysis, user.name)
  const [to, setTo] = useState('')
  const [subject, setSubject] = useState(draft.subject)
  const [body, setBody] = useState(draft.body)
  const [msg, setMsg] = useState('')
  const [logged, setLogged] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const firstRef = useRef<HTMLInputElement>(null)
  const c = row.analysis.customer

  useEffect(() => {
    firstRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'Tab' && ref.current) {
        const list = Array.from(ref.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,textarea'))
        const first = list[0], last = list[list.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [onClose])

  // Log once per modal, the first time the draft is actually used.
  const logOnce = (how: string) => {
    if (logged) return
    setLogged(true)
    logAction(c.id, 'Emailed', `${how}: "${subject}"`)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`)
      setMsg('Copied to clipboard. Logged as Emailed.')
      logOnce('Copied email draft')
    } catch {
      setMsg('Could not copy. Select the text and copy it manually.')
    }
  }

  const mailto = `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} aria-hidden />
      <div ref={ref} data-modal="true" role="dialog" aria-modal="true" aria-labelledby="email-title" className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 id="email-title" className="text-lg font-bold text-slate-900">Email {c.name}</h2>
            <p className="text-sm text-slate-500">Drafted for a {row.analysis.opportunityType} opportunity. Edit anything before sending.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close email" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">✕</button>
        </div>
        <div className="mt-4 space-y-3">
          <label className="block text-sm font-medium text-slate-700">To
            <input ref={firstRef} type="email" className={`${inputCls} mt-1`} value={to} onChange={(e) => setTo(e.target.value)} placeholder="Add the contact's email (none is on file)" />
          </label>
          <label className="block text-sm font-medium text-slate-700">Subject
            <input className={`${inputCls} mt-1`} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </label>
          <label className="block text-sm font-medium text-slate-700">Body
            <textarea className={`${inputCls} mt-1 font-mono text-[13px]`} rows={12} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className={btnPrimary} onClick={copy}>Copy</button>
          <a className={btnSecondary} href={mailto} onClick={() => { logOnce('Opened in mail app'); setMsg('Opened in your mail app. Logged as Emailed.') }}>Open in mail app</a>
          <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
          <p role="status" className="text-sm text-emerald-700">{msg}</p>
        </div>
        <p className="mt-2 text-xs text-slate-500">Using a draft logs one "Emailed" action to this customer's history.</p>
      </div>
    </div>,
    document.body,
  )
}

export function EmailButton({ row }: { row: Row }) {
  const { can } = useStore()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Gate allowed={can.log} reason={DENIED_REASON.log}>
        <button type="button" className={btnSecondary} onClick={() => setOpen(true)}>✉ Email customer</button>
      </Gate>
      {open && <EmailModal row={row} onClose={() => setOpen(false)} />}
    </>
  )
}

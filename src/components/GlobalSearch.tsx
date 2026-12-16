import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { SearchIcon } from './icons'
import { PriorityBadge } from './ui'

/** Customer-name search. Press "/" to focus it from anywhere. */
export function GlobalSearch({ onOpen }: { onOpen: (id: string) => void }) {
  const { rows } = useStore()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)

  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    return t ? rows.filter((r) => r.analysis.customer.name.toLowerCase().includes(t)) : []
  }, [q, rows])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(el.tagName) && !el.isContentEditable) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    const onDown = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [])

  const pick = (id: string) => {
    onOpen(id)
    setQ('')
    setOpen(false)
    input.current?.blur()
  }
  const show = open && q.trim().length > 0

  return (
    <div ref={box} className="relative w-full max-w-md">
      <label className="relative block">
        <span className="sr-only">Search customers by name</span>
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><SearchIcon size={18} /></span>
        <input
          ref={input}
          role="combobox"
          aria-expanded={show}
          aria-controls="search-results"
          aria-autocomplete="list"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0) }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
            else if (e.key === 'Enter' && results[active]) {
              e.preventDefault() // otherwise Enter would also press the panel's Close button, which takes focus
              pick(results[active].analysis.customer.id)
            }
            else if (e.key === 'Escape') { setOpen(false); setQ(''); input.current?.blur() }
          }}
          placeholder="Search customers  ( / )"
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-500"
        />
      </label>
      {show && (
        <ul id="search-results" role="listbox" aria-label="Matching customers" className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
          {results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-slate-600">No customer called "{q.trim()}".</li>
          ) : (
            results.map((r, i) => (
              <li key={r.analysis.customer.id} role="option" aria-selected={i === active}>
                <button type="button" onMouseEnter={() => setActive(i)} onClick={() => pick(r.analysis.customer.id)} className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm ${i === active ? 'bg-indigo-50' : ''}`}>
                  <span>
                    <span className="block font-medium text-slate-900">{r.analysis.customer.name}</span>
                    <span className="block text-xs text-slate-600">{r.analysis.customer.product} · {r.rep.name}</span>
                  </span>
                  <PriorityBadge priority={r.analysis.priority} />
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { SearchIcon } from './icons'
import { PriorityBadge, StatusChip } from './ui'

/** Wraps the matching part of a name in <mark>. */
function highlight(text: string, q: string): ReactNode {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1
  if (i < 0) return text
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-amber-200 px-0.5 text-slate-900">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  )
}

/**
 * An icon that grows into a search field. Open it with a click, "/" or Ctrl/Cmd+K.
 * Collapses on Esc, or when it loses focus while empty.
 */
export function GlobalSearch({ onOpen, onExpandedChange }: { onOpen: (id: string) => void; onExpandedChange?: (expanded: boolean) => void }) {
  const { rows } = useStore()
  const [expanded, setExpandedState] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [listOpen, setListOpen] = useState(true)
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)

  const setExpanded = useCallback((v: boolean) => { setExpandedState(v); onExpandedChange?.(v) }, [onExpandedChange])
  const expand = useCallback(() => { setExpanded(true); setListOpen(true) }, [setExpanded])
  const collapse = useCallback(() => { setQ(''); setExpanded(false) }, [setExpanded])

  const query = q.trim()
  const results = useMemo(
    () => (query ? rows.filter((r) => r.analysis.customer.name.toLowerCase().includes(query.toLowerCase())).slice(0, 8) : []),
    [query, rows],
  )

  useEffect(() => { if (expanded) input.current?.focus() }, [expanded])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing = /INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); expand(); input.current?.focus() }
      else if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); expand() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [expand])

  const pick = (id: string) => {
    onOpen(id)
    collapse()
  }
  const show = expanded && listOpen && query.length > 0

  return (
    <div
      ref={box}
      onBlur={(e) => {
        if (box.current?.contains(e.relatedTarget as Node)) return
        if (!q.trim()) collapse()
        else setListOpen(false)
      }}
      className={`relative h-10 overflow-visible transition-[width] duration-200 ease-out motion-reduce:transition-none ${expanded ? 'w-full sm:w-80' : 'w-10'}`}
    >
      <div className={`flex h-10 w-full items-center overflow-hidden rounded-lg border bg-white ${expanded ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-slate-300 hover:bg-slate-50'}`}>
        <button
          type="button"
          onClick={() => (expanded ? input.current?.focus() : expand())}
          aria-label="Search customers"
          aria-expanded={expanded}
          aria-keyshortcuts="/ Control+K Meta+K"
          title="Search customers (/ or Ctrl+K)"
          className="flex h-10 w-10 shrink-0 items-center justify-center text-slate-700"
        >
          <SearchIcon size={18} />
        </button>
        {expanded && (
          <input
            ref={input}
            role="combobox"
            aria-label="Search customers"
            aria-expanded={show}
            aria-controls="search-results"
            aria-autocomplete="list"
            aria-activedescendant={show && results[active] ? `search-opt-${results[active].analysis.customer.id}` : undefined}
            value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0); setListOpen(true) }}
            onFocus={() => setListOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
              else if (e.key === 'Enter' && results[active]) {
                e.preventDefault() // otherwise Enter would also press the Close button of the window that opens and takes focus
                pick(results[active].analysis.customer.id)
              } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); collapse() }
            }}
            placeholder="Search customers"
            className="h-full min-w-0 flex-1 bg-transparent pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none"
          />
        )}
      </div>
      {show && (
        <ul id="search-results" role="listbox" aria-label="Matching customers" className="fixed inset-x-3 top-16 z-30 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl sm:absolute sm:inset-x-auto sm:left-0 sm:top-12 sm:w-[26rem]">
          {results.length === 0 ? (
            <li className="px-3 py-3 text-sm text-slate-700">No customer called "{query}".</li>
          ) : (
            results.map((r, i) => (
              <li key={r.analysis.customer.id} id={`search-opt-${r.analysis.customer.id}`} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(r.analysis.customer.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left ${i === active ? 'bg-indigo-50' : ''}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900">{highlight(r.analysis.customer.name, query)}</span>
                    <span className="block truncate text-xs text-slate-600">{r.analysis.customer.product} {r.analysis.customer.version}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <PriorityBadge priority={r.analysis.priority} />
                    <StatusChip status={r.status} />
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}

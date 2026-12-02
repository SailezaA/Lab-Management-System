// Spotlight-style search: one modal used by the navbar, the home hero and the phone menu.
// Opens with "/" or Ctrl/⌘ K. Results update as you type: tests (from Frappe), packages,
// conditions and departments, all reachable with the arrow keys.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { fastLabel, fmt, plural } from '@/lib/format'
import { POPULAR_IDS } from '@/lib/search'
import type { LabTest } from '@/lib/types'
import { searchQuery } from '@/queries'
import { useCatalog } from '@/store/LabStore'
import { Icon, type IconName } from './Icon'
import { AddButton } from './ui'

/* ------------------------------------------------------------------ context */

type OpenSearch = (initial?: string) => void
const SearchContext = createContext<OpenSearch | null>(null)

export function useOpenSearch() {
  const ctx = useContext(SearchContext)
  if (!ctx) throw new Error('useOpenSearch must be used inside <SearchPaletteProvider>')
  return ctx
}

/** Short label for the keyboard shortcut: ⌘K on Apple devices, Ctrl K elsewhere. */
export function useShortcutLabel() {
  const [label, setLabel] = useState('/')
  useEffect(() => setLabel(/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'), [])
  return label
}

export function SearchPaletteProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; initial: string }>({ open: false, initial: '' })
  const open = useCallback<OpenSearch>((initial = '') => setState({ open: true, initial }), [])

  // "/" (outside a text field) and Ctrl/⌘ K open the search from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const typing = !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setState((s) => ({ open: !s.open, initial: '' }))
      } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        open()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <SearchContext.Provider value={open}>
      {children}
      {state.open && <SearchPalette initial={state.initial} onClose={() => setState({ open: false, initial: '' })} />}
    </SearchContext.Provider>
  )
}

/* ------------------------------------------------------------------ recent searches */

const RECENT_KEY = 'ppl_recent_searches'
const MAX_RECENT = 5

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, MAX_RECENT) : []
  } catch {
    return []
  }
}
function writeRecent(list: string[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, MAX_RECENT)))
  } catch {
    /* private mode */
  }
}

/* ------------------------------------------------------------------ helpers */

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean)
const matchesAll = (hay: string, ws: string[]) => ws.every((w) => hay.toLowerCase().includes(w))

/** Bold the parts of `text` that match any of the typed words. */
function Highlight({ text, q }: { text: string; q: string }) {
  const ws = words(q).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!ws.length) return <>{text}</>
  const parts = text.split(new RegExp(`(${ws.join('|')})`, 'gi'))
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>
}

interface Item {
  key: string
  kind: 'row' | 'chip'
  icon: IconName
  label: ReactNode
  meta?: ReactNode
  aside?: ReactNode
  onSelect: () => void
  onRemove?: () => void
}
interface Section {
  title: string
  items: Item[]
  action?: { label: string; onClick: () => void }
}

/* ------------------------------------------------------------------ palette */

function SearchPalette({ initial, onClose }: { initial: string; onClose: () => void }) {
  const navigate = useNavigate()
  const catalog = useCatalog()
  const [text, setText] = useState(initial)
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const q = text.trim()
  const debounced = useDebounced(q.toLowerCase(), 140)
  const live = useQuery({ ...searchQuery({ q: debounced }), enabled: !!debounced })
  const settled = !!debounced && debounced === q.toLowerCase() && !live.isFetching

  // Open: remember focus, lock scroll, focus the field. Close: put everything back.
  useEffect(() => {
    setRecent(readRecent())
    const before = document.activeElement as HTMLElement | null
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    inputRef.current?.focus()
    inputRef.current?.select()
    return () => {
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [])

  const remember = (term: string) => {
    const t = term.trim()
    if (!t) return
    const next = [t, ...readRecent().filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, MAX_RECENT)
    writeRecent(next)
  }
  const go = (to: () => void, term?: string) => {
    if (term) remember(term)
    onClose()
    to()
  }
  const seeAll = (term = q) => go(() => navigate({ to: '/tests', search: { q: term || undefined } }), term)
  const openTest = (t: LabTest) => go(() => navigate({ to: '/tests/$slug', params: { slug: t.id } }), q)

  const sections: Section[] = useMemo(() => {
    const ws = words(q)
    const testRow = (t: LabTest): Item => ({
      key: `t:${t.id}`,
      kind: 'row',
      icon: 'flask',
      label: <Highlight text={t.name} q={q} />,
      meta: (
        <>
          {t.aka && (
            <>
              <Highlight text={t.aka} q={q} /> ·{' '}
            </>
          )}
          {t.cat} · {t.sample} · {fastLabel(t.fast)} · Report {t.tat}
        </>
      ),
      aside: (
        <>
          <span className="sp-price">{fmt(t.price)}</span>
          <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <AddButton id={t.id} size="sm" />
          </span>
        </>
      ),
      onSelect: () => openTest(t),
    })
    const condCount = (k: string) => catalog.tests.filter((t) => t.cond.some((c) => c.includes(k))).length

    if (!ws.length) {
      const popular = POPULAR_IDS.map((id) => catalog.tests.find((t) => t.id === id)).filter((t): t is LabTest => !!t)
      const out: Section[] = []
      if (recent.length)
        out.push({
          title: 'Recent searches',
          action: {
            label: 'Clear',
            onClick: () => {
              writeRecent([])
              setRecent([])
            },
          },
          items: recent.map((r) => ({
            key: `r:${r}`,
            kind: 'row',
            icon: 'clock',
            label: r,
            onSelect: () => seeAll(r),
            onRemove: () => {
              const next = recent.filter((x) => x !== r)
              writeRecent(next)
              setRecent(next)
            },
          })),
        })
      out.push({
        title: 'Search by condition',
        items: catalog.conditions
          .filter((c) => c.showOnHome)
          .map((c) => ({ key: `c:${c.k}`, kind: 'chip', icon: 'pulse', label: c.l, onSelect: () => go(() => navigate({ to: '/tests', search: { q: c.k } }), c.l) })),
      })
      if (popular.length) out.push({ title: 'Popular tests', items: popular.map(testRow) })
      out.push({
        title: 'Browse departments',
        items: catalog.categories.slice(1).map((c) => ({ key: `d:${c}`, kind: 'chip', icon: 'drop', label: c, onSelect: () => go(() => navigate({ to: '/tests', search: { cat: c } })) })),
      })
      return out
    }

    const out: Section[] = []
    const conds = catalog.conditions.filter((c) => c.showOnHome && (matchesAll(c.l, ws) || matchesAll(c.k, ws)))
    if (conds.length)
      out.push({
        title: 'Conditions',
        items: conds.slice(0, 4).map((c) => ({
          key: `c:${c.k}`,
          kind: 'row',
          icon: 'pulse',
          label: (
            <>
              Tests for <Highlight text={c.l} q={q} />
            </>
          ),
          aside: <span className="sp-count">{plural(condCount(c.k), 'test')}</span>,
          onSelect: () => go(() => navigate({ to: '/tests', search: { q: c.k } }), c.l),
        })),
      })
    const tests = live.data?.results ?? []
    if (tests.length) out.push({ title: live.data && live.data.total > tests.length ? `Tests · top ${Math.min(6, tests.length)} of ${live.data.total}` : 'Tests', items: tests.slice(0, 6).map(testRow) })
    const pkgs = catalog.packages.filter((p) => matchesAll(`${p.name} ${p.forWho} ${p.items.map((i) => i.name).join(' ')}`, ws))
    if (pkgs.length)
      out.push({
        title: 'Health packages',
        items: pkgs.slice(0, 3).map((p) => ({
          key: `p:${p.id}`,
          kind: 'row',
          icon: 'shield',
          label: <Highlight text={p.name} q={q} />,
          meta: `${plural(p.items.length, 'test')} · ${plural(p.params, 'parameter')}${p.forWho ? ` · ${p.forWho}` : ''}`,
          aside: (
            <>
              <span className="sp-price">{fmt(p.price)}</span>
              <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                <AddButton id={p.id} size="sm" />
              </span>
            </>
          ),
          onSelect: () => go(() => navigate({ to: '/packages' }), q),
        })),
      })
    const depts = catalog.categories.slice(1).filter((c) => matchesAll(c, ws))
    if (depts.length)
      out.push({
        title: 'Departments',
        items: depts.map((c) => ({ key: `d:${c}`, kind: 'chip', icon: 'drop', label: <Highlight text={c} q={q} />, onSelect: () => go(() => navigate({ to: '/tests', search: { cat: c } })) })),
      })
    out.push({
      title: '',
      items: [
        {
          key: 'all',
          kind: 'row',
          icon: 'arrow',
          label: (
            <>
              See all results for <strong>“{q}”</strong>
            </>
          ),
          aside: live.data && settled ? <span className="sp-count">{plural(live.data.total, 'test')}</span> : null,
          onSelect: () => seeAll(),
        },
      ],
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, live.data, settled, recent, catalog])

  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections])
  useEffect(() => setActive(0), [q])
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (text) setText('')
      else onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => (i + 1) % Math.max(flat.length, 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (i - 1 + flat.length) % Math.max(flat.length, 1))
    } else if (e.key === 'Enter') {
      // A focused button (Add, Clear, ×) handles its own Enter.
      if ((e.target as HTMLElement).tagName === 'BUTTON') return
      e.preventDefault()
      const item = flat[active]
      if (item) item.onSelect()
      else if (q) seeAll()
    } else if (e.key === 'Tab' && panelRef.current) {
      // Keep keyboard focus inside the dialog.
      const nodes = [...panelRef.current.querySelectorAll<HTMLElement>('input, button:not([disabled])')]
      const [a, z] = [nodes[0], nodes[nodes.length - 1]]
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault()
        z.focus()
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault()
        a.focus()
      }
    }
  }

  const searching = !!q && (!settled || live.isFetching)
  const nothing = !!q && settled && flat.length === 1 // only "see all"
  let idx = -1

  return createPortal(
    <div className="sp-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panelRef} className="sp-panel" role="dialog" aria-modal="true" aria-label="Search tests" onKeyDown={onKeyDown}>
        <div className="sp-field">
          <Icon name="search" size={20} />
          <input
            ref={inputRef}
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search tests, conditions, packages…"
            aria-label="Search tests, conditions and packages"
            aria-controls="sp-results"
            aria-activedescendant={flat[active] ? `sp-${flat[active].key}` : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          {searching && <span className="spinner sp-spinner" aria-hidden="true" />}
          {text && (
            <button type="button" className="sp-clear" aria-label="Clear search" onClick={() => (setText(''), inputRef.current?.focus())}>
              <Icon name="x" size={16} strokeWidth={2} />
            </button>
          )}
          <button type="button" className="sp-esc" onClick={onClose}>
            <span className="wide-only">Esc</span>
            <span className="narrow-only">Close</span>
          </button>
        </div>

        <div ref={listRef} id="sp-results" className="sp-results" role="listbox" aria-label="Search results">
          {q && !settled && !live.data && (
            <div className="sp-skeletons" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="sp-skeleton" />
              ))}
            </div>
          )}

          {nothing && (
            <div className="sp-empty">
              <span className="sp-empty-icon">
                <Icon name="search" size={22} />
              </span>
              <div className="fw700">No tests match “{q}”</div>
              <div className="muted small">Check the spelling, or try a condition like “sugar”, “thyroid” or “fever”.</div>
            </div>
          )}

          {sections.map((s) => {
            const chips = s.items.length > 0 && s.items.every((i) => i.kind === 'chip')
            return (
              <section key={s.title || 'footer'} className="sp-section">
                {s.title && (
                  <div className="sp-section-head">
                    <span>{s.title}</span>
                    {s.action && (
                      <button type="button" className="link-btn small" onClick={s.action.onClick}>
                        {s.action.label}
                      </button>
                    )}
                  </div>
                )}
                <div className={chips ? 'sp-chips' : 'sp-rows'}>
                  {s.items.map((it) => {
                    idx += 1
                    const i = idx
                    const on = i === active
                    return chips ? (
                      <button
                        key={it.key}
                        id={`sp-${it.key}`}
                        type="button"
                        role="option"
                        aria-selected={on}
                        data-active={on}
                        className={`chip chip-sm sp-chip ${on ? 'is-active' : ''}`}
                        onMouseMove={() => setActive(i)}
                        onClick={it.onSelect}
                      >
                        {it.label}
                      </button>
                    ) : (
                      <div
                        key={it.key}
                        id={`sp-${it.key}`}
                        role="option"
                        aria-selected={on}
                        data-active={on}
                        className={`sp-row ${on ? 'is-active' : ''} ${it.key === 'all' ? 'sp-row-all' : ''}`}
                        onMouseMove={() => setActive(i)}
                        onClick={it.onSelect}
                      >
                        <span className="sp-row-icon">
                          <Icon name={it.icon} size={17} />
                        </span>
                        <span className="sp-row-main">
                          <span className="sp-row-label">{it.label}</span>
                          {it.meta && <span className="sp-row-meta">{it.meta}</span>}
                        </span>
                        {it.aside && <span className="sp-row-aside">{it.aside}</span>}
                        {it.onRemove && (
                          <button
                            type="button"
                            className="sp-remove"
                            aria-label="Remove from recent searches"
                            onClick={(e) => {
                              e.stopPropagation()
                              it.onRemove!()
                            }}
                          >
                            <Icon name="x" size={14} strokeWidth={2} />
                          </button>
                        )}
                        {on && <span className="sp-enter" aria-hidden="true">↵</span>}
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>

        <div className="sp-foot wide-only" aria-hidden="true">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>↵</kbd> open
          </span>
          <span>
            <kbd>esc</kbd> {text ? 'clear' : 'close'}
          </span>
          <span className="sp-foot-brand">Prices in NPR, from the lab's live list</span>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/* ------------------------------------------------------------------ triggers */

/** A button that looks like a search field and opens the palette. */
export function SearchTrigger({ variant, placeholder, onOpen }: { variant: 'nav' | 'hero' | 'drawer'; placeholder?: string; onOpen?: () => void }) {
  const open = useOpenSearch()
  const shortcut = useShortcutLabel()
  return (
    <button
      type="button"
      className={`search-trigger search-trigger-${variant}`}
      aria-haspopup="dialog"
      onClick={() => {
        onOpen?.()
        open()
      }}
      onKeyDown={(e) => {
        // Start typing on the trigger: open the palette with that first letter.
        if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && e.key !== ' ') {
          e.preventDefault()
          onOpen?.()
          open(e.key)
        }
      }}
    >
      <Icon name="search" size={variant === 'hero' ? 21 : 17} />
      <span className="search-trigger-text">{placeholder ?? 'Search tests or conditions'}</span>
      {variant === 'hero' ? (
        <span className="btn btn-primary searchbar-submit">Search</span>
      ) : (
        variant === 'nav' && (
          <>
            <span className="kbd">{shortcut}</span>
            <span className="search-trigger-go" aria-hidden="true">
              <Icon name="arrow" size={15} strokeWidth={2.2} />
            </span>
          </>
        )
      )}
    </button>
  )
}

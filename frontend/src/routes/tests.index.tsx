import { Modal } from '@/components/feedback'
import { Suspense, useDeferredValue, useEffect, useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Spinner } from '@/components/RouteStates'
import { SearchInput } from '@/components/SearchInput'
import { AddButton, FastTag, Segmented, usePriceBits } from '@/components/ui'
import { fastLabel, fmt, offPct, paramsLabel, plural } from '@/lib/format'
import { MAX_COMPARE, PRICE_STEP, priceRange, sampleTypes, testsSearchSchema, toSearchArgs, type SortKey, type TestsSearch } from '@/lib/search'
import type { LabTest } from '@/lib/types'
import { searchQuery } from '@/queries'
import { useCatalog, useLab } from '@/store/LabStore'

export const Route = createFileRoute('/tests/')({
  validateSearch: (search) => testsSearchSchema.parse(search),
  loaderDeps: ({ search }) => toSearchArgs(search),
  // Not awaited: the page shell streams immediately and results stream in when Frappe answers.
  loader: ({ context, deps }) => {
    void context.queryClient.prefetchQuery(searchQuery(deps))
  },
  head: ({ match }) => {
    const s = match.search
    const title = s.q ? `Tests for “${s.q}”` : s.cat ? `${s.cat} tests` : 'All lab tests'
    return { meta: [{ title: `${title} · Pathology Lab` }] }
  },
  component: SearchPage,
})

/** Drop defaults so URLs stay short and shareable. */
function clean(s: TestsSearch): TestsSearch {
  return {
    q: s.q || undefined,
    cat: s.cat && s.cat !== 'All' ? s.cat : undefined,
    maxPrice: s.maxPrice || undefined,
    fast: s.fast,
    sample: s.sample,
    sort: s.sort && s.sort !== 'relevance' ? s.sort : undefined,
    view: s.view && s.view !== 'cards' ? s.view : undefined,
  }
}

function useSetSearch() {
  const navigate = Route.useNavigate()
  return (patch: Partial<TestsSearch>) => navigate({ search: (prev) => clean({ ...prev, ...patch }), replace: true, resetScroll: false })
}

function SearchPage() {
  const search = Route.useSearch()
  const args = Route.useLoaderDeps()
  const { conditions } = useCatalog()
  const { compare } = useLab()
  const setSearch = useSetSearch()
  const q = (search.q ?? '').toLowerCase()
  const title = search.q ? `Results for “${search.q}”` : search.cat ? `${search.cat} tests` : 'All tests'
  const live = useQuery(searchQuery(args))

  return (
    <>
      <PageHeader eyebrow="Find a test" title={title} lede="Filter by department, price, fasting and sample type. Compare up to three tests side by side.">
        <div className="search-head-bar">
          {/* Results update as you type; the query stays in the URL so the page can be shared. */}
          <SearchInput
            size="lg"
            value={search.q ?? ''}
            onChange={(v) => setSearch({ q: v || undefined })}
            placeholder="Search tests or conditions"
            label="Search tests or conditions"
            busy={live.isFetching}
            count={live.data ? plural(live.data.total, 'test') : undefined}
            delay={300}
          />
        </div>
      </PageHeader>
      <div className="container page page-search">
        <div className="chip-scroll">
          {conditions
            .filter((c) => c.showOnHome)
            .map((c) => (
              <button
                key={c.k}
                type="button"
                className={`chip ${q === c.k ? 'is-on' : ''}`}
                aria-pressed={q === c.k}
                onClick={() => setSearch({ q: q === c.k ? undefined : c.k, cat: undefined })}
              >
                {c.l}
              </button>
            ))}
        </div>

        <div className="search-layout">
          <FilterPanel search={search} />

          <div className="search-results">
            <Suspense fallback={<Spinner label="Finding tests…" />}>
              <Results search={search} args={args} />
            </Suspense>
          </div>
        </div>

        {compare.length > 0 && <CompareTray />}
      </div>
    </>
  )
}

function Results({ search, args }: { search: TestsSearch; args: ReturnType<typeof toSearchArgs> }) {
  // Deferred so changing a filter keeps the current results on screen (dimmed) while
  // the new ones load, instead of falling back to the spinner.
  const key = JSON.stringify(args)
  const deferredKey = useDeferredValue(key)
  const isPlaceholderData = deferredKey !== key
  const { data } = useSuspenseQuery(searchQuery(JSON.parse(deferredKey)))
  const setSearch = useSetSearch()
  const view = search.view ?? 'cards'
  const results = data.results

  return (
    <div className={`stack-14 ${isPlaceholderData ? 'is-stale' : ''}`} aria-busy={isPlaceholderData}>
      <div className="results-bar">
        <div className="muted fw600" aria-live="polite">
          {plural(results.length, 'test')}
        </div>
        <div className="results-tools">
          <label className="sort-label">
            Sort
            <select className="select" value={search.sort ?? 'relevance'} onChange={(e) => setSearch({ sort: e.target.value as SortKey })}>
              <option value="relevance">Most relevant</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="discount">Biggest discount</option>
            </select>
          </label>
          <Segmented
            value={view}
            onChange={(v) => setSearch({ view: v })}
            options={[
              ['cards', 'Cards'],
              ['rows', 'List'],
            ]}
          />
        </div>
      </div>

      {results.length === 0 && (
        <div className="empty">
          <div className="fw700 xl">No tests match these filters</div>
          <div className="muted">Try raising the price limit or clearing the category.</div>
          <Link to="/tests" search={{ sort: search.sort, view: search.view }} className="btn btn-primary btn-md">
            Clear search & filters
          </Link>
        </div>
      )}

      {results.length > 0 && view === 'cards' && (
        <div className="grid grid-260">
          {results.map((t) => (
            <TestCard key={t.id} t={t} />
          ))}
        </div>
      )}

      {results.length > 0 && view === 'rows' && (
        <div className="card list-card">
          {results.map((t) => (
            <TestRow key={t.id} t={t} />
          ))}
        </div>
      )}
    </div>
  )
}

function FilterPanel({ search }: { search: TestsSearch }) {
  const { categories, tests } = useCatalog()
  const range = priceRange(tests)
  const samples = sampleTypes(tests)
  const setSearch = useSetSearch()
  const args = Route.useLoaderDeps()
  // Same query as the results; counts appear as soon as it resolves (no extra request).
  const counts = useQuery(searchQuery(args)).data?.categoryCounts
  const cat = search.cat ?? 'All'
  const cats = categories.map((c) => ({ label: c, count: counts?.[c] ?? 0 })).filter((c) => !counts || c.count > 0 || c.label === cat)

  // The slider moves locally and only updates the URL (and asks Frappe) when released.
  const [price, setPrice] = useState(search.maxPrice ?? range.max)
  useEffect(() => setPrice(search.maxPrice ?? range.max), [search.maxPrice, range.max])
  // The top of the slider means "no limit", so new, pricier tests aren't hidden by an old URL.
  const commitPrice = () => setSearch({ maxPrice: price >= range.max ? undefined : price })

  return (
    <aside className="card filter-panel" aria-label="Filters">
      <div className="row-between">
        <div className="fw700 lg">Filters</div>
        <button type="button" className="link-btn" onClick={() => setSearch({ cat: undefined, maxPrice: undefined, fast: undefined, sample: undefined, sort: undefined })}>
          Reset
        </button>
      </div>

      <div className="stack-4">
        <div className="eyebrow mb-4">Category / organ</div>
        {cats.map((c) => (
          <button key={c.label} type="button" className={`list-btn ${cat === c.label ? 'is-on' : ''}`} onClick={() => setSearch({ cat: c.label })}>
            <span>{c.label}</span>
            <span className="count">{counts ? c.count : ''}</span>
          </button>
        ))}
      </div>

      <div className="stack-8">
        <div className="row-between baseline">
          <div className="eyebrow">Price up to</div>
          <div className="fw700">{price >= range.max ? 'Any price' : fmt(price)}</div>
        </div>
        <input
          type="range"
          className="range"
          min={range.min}
          max={range.max}
          step={PRICE_STEP}
          value={price}
          aria-label="Maximum price"
          onChange={(e) => setPrice(Number(e.target.value))}
          onPointerUp={commitPrice}
          onKeyUp={commitPrice}
        />
        <div className="row-between faint xsmall">
          <span>{fmt(range.min)}</span>
          <span>{fmt(range.max)}</span>
        </div>
      </div>

      <OptGroup
        label="Fasting"
        value={search.fast ?? 'any'}
        onChange={(v) => setSearch({ fast: v === 'any' ? undefined : v })}
        options={[
          ['any', 'Any'],
          ['no', 'No fasting'],
          ['yes', 'Fasting'],
        ]}
      />
      {samples.length > 1 && (
        <OptGroup
          label="Sample type"
          value={search.sample ?? 'any'}
          onChange={(v) => setSearch({ sample: v === 'any' ? undefined : v })}
          options={[['any', 'Any'], ...samples.map((x): [string, string] => [x, x])]}
        />
      )}
    </aside>
  )
}

function OptGroup<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="stack-8">
      <div className="eyebrow">{label}</div>
      <div className="chip-row tight">
        {options.map(([k, l]) => (
          <button key={k} type="button" className={`opt-btn ${value === k ? 'is-on' : ''}`} aria-pressed={value === k} onClick={() => onChange(k)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  )
}

function CompareBox({ id, withLabel = false }: { id: string; withLabel?: boolean }) {
  const { compare, toggleCompare } = useLab()
  const on = compare.includes(id)
  const box = <span className={`check ${on ? 'is-on' : ''}`}>{on ? '✓' : ''}</span>
  return (
    <button type="button" className="compare-toggle" title="Compare" aria-label={withLabel ? undefined : 'Compare'} aria-pressed={on} onClick={() => toggleCompare(id)}>
      {box}
      {withLabel && 'Compare'}
    </button>
  )
}

function TestCard({ t }: { t: LabTest }) {
  const p = usePriceBits(t.mrp, t.price)
  return (
    <div className="card card-test">
      <div className="row-between">
        <span className="tag tag-cat">{t.cat}</span>
        <CompareBox id={t.id} withLabel />
      </div>
      <Link to="/tests/$slug" params={{ slug: t.id }} className="card-link stack-2">
        <div className="fw700 lg2 lh13">{t.name}</div>
        <div className="muted small">{[t.aka, paramsLabel(t.params)].filter(Boolean).join(' · ')}</div>
      </Link>
      <div className="chip-row tight">
        <FastTag hours={t.fast} />
        <span className="tag tag-muted">{t.sample} sample</span>
        <span className="tag tag-muted">Report {t.tat}</span>
      </div>
      <div className="card-foot align-end">
        <div>
          <div className="price-line">
            <span className="price price-card">{p.priceFmt}</span>
            {p.mrpFmt && <s className="mrp">{p.mrpFmt}</s>}
          </div>
          {p.offLabel && <div className="off">{p.offLabel}</div>}
        </div>
        <AddButton id={t.id} />
      </div>
    </div>
  )
}

function TestRow({ t }: { t: LabTest }) {
  const p = usePriceBits(t.mrp, t.price)
  return (
    <div className="test-row">
      <CompareBox id={t.id} />
      <Link to="/tests/$slug" params={{ slug: t.id }} className="test-row-main card-link">
        <div className="fw700">{t.name}</div>
        <div className="muted xsmall">
          {t.cat} · {t.sample} · Report {t.tat}
        </div>
      </Link>
      <FastTag hours={t.fast} />
      <div className="test-row-price">
        {p.offLabel && <span className="off">{p.offLabel}</span>}
        {p.mrpFmt && <s className="mrp xsmall">{p.mrpFmt}</s>}
        <span className="price price-sm">{p.priceFmt}</span>
      </div>
      <AddButton id={t.id} size="sm" className="min-w-84" />
    </div>
  )
}

function CompareTray() {
  const { compare, clearCompare } = useLab()
  const { tests } = useCatalog()
  const items = compare.map((id) => tests.find((t) => t.id === id)).filter((t): t is LabTest => !!t)
  const ready = items.length >= 2
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!ready) setOpen(false)
  }, [ready])

  return (
    <div className="compare-tray">
      <div className="grow min0 compare-tray-text">
        <div className="fw700">
          Compare {items.length} of {MAX_COMPARE}
        </div>
        <div className="compare-tray-names">{items.map((t) => t.name).join(' · ')}</div>
      </div>
      <button type="button" className="btn btn-ghost-light" onClick={clearCompare}>
        Clear
      </button>
      <button type="button" className={`btn btn-md ${ready ? 'btn-gold' : 'btn-disabled-dark'}`} disabled={!ready} onClick={() => setOpen(true)}>
        {ready ? 'Compare now' : 'Pick one more'}
      </button>
      <CompareModal open={open} items={items} onClose={() => setOpen(false)} />
    </div>
  )
}

function CompareModal({ open, items, onClose }: { open: boolean; items: LabTest[]; onClose: () => void }) {
  const { settings } = useCatalog()
  const off = (t: LabTest) => (settings.showDiscounts && t.mrp > t.price ? `${offPct(t.mrp, t.price)}% off` : '—')

  const rows: [string, (t: LabTest) => string][] = [
    [settings.showDiscounts ? 'Offer price' : 'Price', (t) => fmt(t.price)],
    // MRP and discount only when the lab shows discounts, like everywhere else on the site.
    ...(settings.showDiscounts
      ? ([
          ['MRP', (t) => fmt(t.mrp)],
          ['Discount', off],
        ] as [string, (t: LabTest) => string][])
      : []),
    ['Sample', (t) => t.sample],
    ['Fasting', (t) => fastLabel(t.fast)],
    ['Report in', (t) => t.tat],
    ['Parameters', (t) => String(t.params)],
    ['Department', (t) => t.cat],
  ]

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Compare tests" description={`${items.length} tests side by side. Add any of them to your cart from here.`}>
      <div className="scroll-x">
        <div className="cmp-table">
          <div className="cmp-row cmp-head">
            <div className="cmp-label" />
            {items.map((t) => (
              <div key={t.id} className="cmp-cell stack-8">
                <div className="fw700 lg lh13">{t.name}</div>
                <AddButton id={t.id} size="sm" className="self-start" />
              </div>
            ))}
          </div>
          {rows.map(([label, f]) => (
            <div key={label} className="cmp-row">
              <div className="cmp-label">{label}</div>
              {items.map((t) => (
                <div key={t.id} className="cmp-cell fw600">
                  {f(t)}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}

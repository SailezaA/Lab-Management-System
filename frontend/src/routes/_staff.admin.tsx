import { useConfirm, useToast } from '@/components/feedback'
import { SearchInput } from '@/components/SearchInput'
import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Spinner } from '@/components/RouteStates'
import { FormError } from '@/components/ui'
import { updatePricing, type PricingChange } from '@/functions/admin'
import { offPct, plural } from '@/lib/format'
import type { PricingRow } from '@/lib/types'
import { PUBLIC_PRICE_KEYS, pricingQuery } from '@/queries'

export const Route = createFileRoute('/_staff/admin')({
  loader: ({ context }) => context.queryClient.ensureQueryData(pricingQuery('')),
  head: () => ({ meta: [{ title: 'Tests & prices · Staff · Pathology Lab' }] }),
  component: AdminPage,
})

// null = the field was cleared and must be filled in before saving.
type Draft = Record<string, { mrp?: number | null; price?: number | null; listed?: boolean }>

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

const toNumber = (raw: string) => (raw.trim() === '' ? null : Math.max(0, Number(raw)))

/** Staff price manager. Saves straight to Observation Template in Frappe with the staff member's own session. */
function AdminPage() {
  const qc = useQueryClient()
  const [filter, setFilter] = useState('')
  const debounced = useDebounced(filter.trim(), 250)
  const { data: rows = [], isFetching } = useQuery(pricingQuery(debounced))
  const [draft, setDraft] = useState<Draft>({})
  const [savedCount, setSavedCount] = useState<number | null>(null)

  const blanks = Object.values(draft).filter((d) => d.mrp === null || d.price === null).length
  const changes: PricingChange[] = useMemo(
    () => Object.entries(draft).map(([name, d]) => ({ name, mrp: d.mrp ?? undefined, price: d.price ?? undefined, listed: d.listed })),
    [draft],
  )
  const dirty = changes.length > 0

  const edit = (row: PricingRow, patch: Draft[string]) => {
    setSavedCount(null)
    setDraft((d) => {
      const merged = { ...d[row.name], ...patch }
      // Drop fields that are back to their saved value.
      for (const k of Object.keys(merged) as (keyof typeof merged)[]) if (merged[k] === row[k]) delete merged[k]
      const next = { ...d, [row.name]: merged }
      if (!Object.keys(merged).length) delete next[row.name]
      return next
    })
  }

  const toast = useToast()
  const confirm = useConfirm()
  const discard = async () => {
    const ok = await confirm({
      tone: 'danger',
      title: `Discard ${plural(changes.length, 'unsaved change')}?`,
      message: 'Your edits to prices and listings will be lost. Nothing has been saved to the ERP yet.',
      confirmLabel: 'Discard changes',
      cancelLabel: 'Keep editing',
    })
    if (ok) {
      setDraft({})
      toast.info('Changes discarded')
    }
  }

  const save = useMutation({
    mutationFn: () => updatePricing({ data: changes }),
    onError: () => toast.error("Prices weren't saved", { description: 'Fix the highlighted problem and try again. Nothing was changed in the ERP.' }),
    onSuccess: async (res) => {
      setDraft({})
      setSavedCount(res.saved)
      toast.success(`Saved ${plural(res.saved, 'change')} to the ERP`, { description: 'The patient website now shows the new prices.' })
      await qc.invalidateQueries({ queryKey: ['pricing'] })
      // Patient-facing pages pick up the new prices immediately.
      await Promise.all(PUBLIC_PRICE_KEYS.map((queryKey) => qc.invalidateQueries({ queryKey: [...queryKey] })))
    },
  })

  return (
    <>
      <PageHeader eyebrow="Staff · price manager" title="Tests & prices" lede="Saves to Observation Template in the ERP. The patient site shows new prices right away.">
        <div className="btn-row">
          <SearchInput
            className="admin-filter"
            value={filter}
            onChange={setFilter}
            delay={0}
            placeholder="Filter by name or code"
            label="Filter tests by name or code"
            busy={isFetching && !!debounced}
            count={debounced ? plural(rows.length, 'match', 'matches') : undefined}
          />
          <button
            type="button"
            className={`btn btn-md ${dirty && !blanks ? 'btn-primary' : savedCount ? 'btn-success' : 'btn-inert-solid'}`}
            disabled={!dirty || blanks > 0 || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending
              ? 'Saving…'
              : blanks
                ? `Fill in ${plural(blanks, 'empty price')}`
                : dirty
                  ? `Save ${plural(changes.length, 'change')}`
                  : savedCount
                    ? 'Saved to ERP'
                    : 'No changes'}
          </button>
          {dirty && (
            <button type="button" className="link-btn muted-link" onClick={discard}>
              Discard
            </button>
          )}
        </div>
      </PageHeader>
      <div className="container page page-admin">
        <FormError error={save.error} title="Prices weren't saved" />

        <div className={`card scroll-x ${isFetching ? 'is-stale' : ''}`}>
          <div className="admin-table">
            <div className="admin-row admin-row-head eyebrow">
              <div>Code</div>
              <div>Test</div>
              <div>Department</div>
              <div>MRP (Rs.)</div>
              <div>Offer (Rs.)</div>
              <div>Discount</div>
              <div>Website</div>
            </div>
            {rows.length === 0 && !isFetching && (
              <div className="admin-empty muted">{debounced ? `No tests match “${debounced}”.` : 'No lab test templates yet. Add them in the ERP.'}</div>
            )}
            {rows.length === 0 && isFetching && <Spinner />}
            {rows.map((r) => {
              const d = draft[r.name] ?? {}
              const mrp = d.mrp === undefined ? r.mrp : d.mrp
              const price = d.price === undefined ? r.price : d.price
              const listed = d.listed ?? r.listed
              const off = mrp != null && price != null ? offPct(mrp, price) : null
              return (
                <div key={r.name} className={`admin-row ${listed ? '' : 'is-hidden'} ${draft[r.name] ? 'is-changed' : ''}`}>
                  <div className="mono muted xsmall">{r.code}</div>
                  <div className="fw600">{r.testName}</div>
                  <div className="body-ink">{r.cat || '—'}</div>
                  <PriceInput label={`${r.testName} MRP`} value={mrp} onChange={(v) => edit(r, { mrp: v })} />
                  <PriceInput label={`${r.testName} offer price`} value={price} onChange={(v) => edit(r, { price: v })} />
                  <div className={`fw700 ${off == null ? 'muted' : off < 0 ? 'danger' : 'success'}`}>{off == null ? '—' : `${off}%`}</div>
                  <button
                    type="button"
                    className={`tag-btn ${listed ? 'is-on' : ''}`}
                    aria-pressed={listed}
                    disabled={!r.slug}
                    title={r.slug ? undefined : 'Set a URL slug in the ERP first'}
                    onClick={() => edit(r, { listed: !listed })}
                  >
                    {listed ? 'Listed' : 'Hidden'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}

function PriceInput({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="stack-2">
      <input
        className="input input-sm"
        type="number"
        min={0}
        aria-label={label}
        aria-invalid={value === null}
        value={value ?? ''}
        onChange={(e) => onChange(toNumber(e.target.value))}
      />
      {value === null && <span className="admin-field-error">Required</span>}
    </div>
  )
}

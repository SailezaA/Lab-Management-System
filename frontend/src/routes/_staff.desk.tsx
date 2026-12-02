import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { Icon } from '@/components/Icon'
import { PageHeader } from '@/components/PageHeader'
import { SearchInput } from '@/components/SearchInput'
import { Spinner } from '@/components/RouteStates'
import { useConfirm, useToast } from '@/components/feedback'
import { FormError, errorMessage } from '@/components/ui'
import { BOOKING_STATUSES, PAYMENT_METHODS, updateBooking, type DeskArgs, type DeskUpdate } from '@/functions/desk'
import { fmt, plural } from '@/lib/format'
import type { BookingStatus, DeskBooking, DeskDay } from '@/lib/types'
import { deskQuery } from '@/queries'

const searchSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  status: z.enum(BOOKING_STATUSES).optional().catch(undefined),
  q: z.string().trim().max(80).optional().catch(undefined),
})

export const Route = createFileRoute('/_staff/desk')({
  validateSearch: (s) => searchSchema.parse(s),
  loaderDeps: ({ search }) => ({ date: search.date, status: search.status, q: search.q }) satisfies DeskArgs,
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(deskQuery(deps)),
  head: () => ({ meta: [{ title: 'Lab visits · Staff · Pathology Lab' }] }),
  component: DeskPage,
})

/** What the main button does next, per status. Requested can also jump straight to Collected (walk-in). */
const NEXT: Partial<Record<BookingStatus, { to: BookingStatus; label: string }[]>> = {
  Requested: [
    { to: 'Confirmed', label: 'Confirm' },
    { to: 'Collected', label: 'Sample collected' },
  ],
  Confirmed: [{ to: 'Collected', label: 'Sample collected' }],
  Collected: [{ to: 'Completed', label: 'Mark completed' }],
}

const STATUS_TAG: Record<BookingStatus, string> = {
  Requested: 'st-requested',
  Confirmed: 'st-confirmed',
  Collected: 'st-collected',
  Completed: 'st-completed',
  Cancelled: 'st-cancelled',
}

/** yyyy-mm-dd shifted by whole days, without time-zone surprises. */
function shiftDay(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

function dayLabel(iso: string, today: string) {
  if (iso === today) return 'Today'
  if (iso === shiftDay(today, 1)) return 'Tomorrow'
  if (iso === shiftDay(today, -1)) return 'Yesterday'
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short' })
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

/** Front desk: the day's lab visits, moved along as patients arrive and samples go to the lab. */
function DeskPage() {
  const search = Route.useSearch()
  const args = Route.useLoaderDeps()
  const navigate = Route.useNavigate()
  const qc = useQueryClient()
  const { data, isFetching, error } = useQuery(deskQuery(args))

  const [q, setQ] = useState(search.q ?? '')
  // Back/forward or a link can change ?q= without typing: follow it.
  useEffect(() => {
    if ((search.q ?? '') !== q.trim()) setQ(search.q ?? '')
  }, [search.q])
  const debounced = useDebounced(q.trim(), 300)
  useEffect(() => {
    if ((search.q ?? '') !== debounced) navigate({ search: (prev) => ({ ...prev, q: debounced || undefined }), replace: true })
  }, [debounced])

  const setSearch = (patch: Partial<DeskArgs>) => navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true })

  const toast = useToast()
  const update = useMutation({
    mutationFn: (u: DeskUpdate) => updateBooking({ data: u }),
    onSuccess: (res, u) => {
      const who = data?.bookings.find((b) => b.name === u.name)?.patientName || u.name
      const erp = `${u.name} · ERP: ${res.erpStatus}`
      if (u.status === 'Cancelled') toast.info(`Booking ${u.name} cancelled`, { description: `${who} · ERP: ${res.erpStatus}` })
      else if (u.status) toast.success(`${who} · ${STATUS_DONE[u.status] ?? u.status}`, { description: erp })
      if (res.sampleCollection && (u.status === 'Collected' || u.paymentStatus === 'Paid'))
        toast.success(`Sample Collection ${res.sampleCollection}`, {
          description:
            u.status === 'Collected'
              ? 'Press Collect there, then enter and approve the results to release the report.'
              : 'Made from the paid invoice. Collect the sample there when the patient is in.',
          action: { label: 'Open in ERP', onClick: () => window.open(res.sampleCollectionUrl, '_blank', 'noopener') },
        })
      if (res.note) toast.warning('No Sample Collection', { description: res.note })
      if (u.paymentStatus === 'Paid' && res.status !== (data?.bookings.find((b) => b.name === u.name)?.status ?? res.status))
        toast.info(`${who} · booking confirmed`, { description: 'Paying confirms the booking.' })
      if (u.paymentStatus === 'Paid') toast.success(`Payment received · ${who}`, { description: `Invoice ${res.invoice} paid by ${res.paymentMethod || 'cash'}` })
      if (u.paymentStatus === 'Unpaid') toast.info(`Marked unpaid · ${who}`, { description: 'The invoice and payment were cancelled in the ERP.' })
      if (u.paymentMethod && !u.paymentStatus) toast.success(`Mode of payment: ${u.paymentMethod}`, { description: `${who} · ${u.name}` })
    },
    // Optimistic: the row changes at once; it rolls back if Frappe refuses.
    onMutate: async (u) => {
      const key = deskQuery(args).queryKey
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<DeskDay>(key)
      if (prev)
        qc.setQueryData<DeskDay>(key, {
          ...prev,
          bookings: prev.bookings.map((b) =>
            b.name === u.name ? { ...b, status: u.status ?? b.status, paymentStatus: u.paymentStatus ?? b.paymentStatus, paymentMethod: u.paymentMethod ?? b.paymentMethod } : b,
          ),
        })
      return { prev, key }
    },
    onError: (e, u, ctx) => {
      if (ctx?.prev) qc.setQueryData(ctx.key, ctx.prev)
      toast.error(`Couldn't update ${u.name}`, { description: `${errorMessage(e)} The change was undone.` })
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['desk'] }),
  })

  const today = data?.today ?? ''
  const date = search.date ?? today
  const searching = !!search.q
  const total = data ? Object.values(data.counts).reduce((a, n) => a + n, 0) : 0
  const active = data ? total - data.counts.Cancelled : 0

  // Group by day (search can span days), then by slot, keeping the server's order.
  const groups = useMemo(() => {
    const out: { key: string; title: string; rows: DeskBooking[] }[] = []
    for (const b of data?.bookings ?? []) {
      const title = searching ? `${dayLabel(b.date, today)} · ${b.slot || 'No slot'}` : b.slot || 'No slot'
      const last = out[out.length - 1]
      if (last && last.key === `${b.date}|${b.slot}`) last.rows.push(b)
      else out.push({ key: `${b.date}|${b.slot}`, title, rows: [b] })
    }
    return out
  }, [data, searching, today])

  return (
    <>
      <PageHeader
        eyebrow="Staff · front desk"
        title={searching ? `Bookings matching “${search.q}”` : `Lab visits · ${date ? dayLabel(date, today) : 'Today'}`}
        lede={
          data &&
          (searching
            ? `${plural(total, 'booking')} on any day.`
            : `${plural(active, 'visit')} booked${data.unpaidTotal > 0 ? ` · ${fmt(data.unpaidTotal)} still to collect` : ''}. New website bookings appear here on their own.`)
        }
      >
        <div className="desk-controls">
          {!searching && today && (
            <div className="seg" role="group" aria-label="Day">
              {[-1, 0, 1].map((n) => {
                const iso = shiftDay(today, n)
                return (
                  <button
                    key={n}
                    type="button"
                    className={`seg-btn ${date === iso ? 'is-on' : ''}`}
                    aria-pressed={date === iso}
                    onClick={() => setSearch({ date: n === 0 ? undefined : iso })}
                  >
                    {dayLabel(iso, today)}
                  </button>
                )
              })}
            </div>
          )}
          {!searching && (
            <input
              className="input input-pill desk-date"
              type="date"
              aria-label="Pick a day"
              value={date}
              onChange={(e) => e.target.value && setSearch({ date: e.target.value === today ? undefined : e.target.value })}
            />
          )}
          <SearchInput
            className="desk-search"
            value={q}
            onChange={setQ}
            delay={0}
            placeholder="Booking ID, name or mobile"
            label="Find a booking on any day"
            busy={isFetching && !!search.q}
            count={data && searching ? plural(data.bookings.length, 'booking') : undefined}
          />
        </div>
      </PageHeader>

      <div className="container page page-desk">
        {data && (
          <div className="chip-row" role="group" aria-label="Filter by status">
            <button type="button" className={`chip ${!search.status ? 'is-on' : ''}`} aria-pressed={!search.status} onClick={() => setSearch({ status: undefined })}>
              All <span className="chip-count">{total}</span>
            </button>
            {BOOKING_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                className={`chip ${search.status === s ? 'is-on' : ''}`}
                aria-pressed={search.status === s}
                onClick={() => setSearch({ status: search.status === s ? undefined : s })}
              >
                {s} <span className="chip-count">{data.counts[s] ?? 0}</span>
              </button>
            ))}
          </div>
        )}

        <FormError error={error} title="Couldn't load visits" />

        {!data && isFetching && <Spinner label="Loading visits…" />}

        {data && data.bookings.length === 0 && (
          <div className="empty">
            <div className="fw700 xl">{searching ? 'No bookings match' : search.status ? `No ${search.status.toLowerCase()} visits` : 'No visits booked'}</div>
            <div className="muted">{searching ? 'Try the full booking ID or the 10-digit mobile number.' : 'Website bookings for this day will show up here.'}</div>
          </div>
        )}

        <div className={`stack-20 ${isFetching ? 'is-stale' : ''}`}>
          {groups.map((g) => (
            <section key={g.key} className="stack-10">
              <div className="desk-slot-head">
                <Icon name="clock" size={16} />
                <span className="fw700">{g.title}</span>
                <span className="muted small">{plural(g.rows.length, 'visit')}</span>
              </div>
              <div className="card list-card">
                {g.rows.map((b) => (
                  <BookingRow key={b.name} b={b} busy={update.isPending && update.variables?.name === b.name} onUpdate={(u) => update.mutate({ name: b.name, ...u })} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  )
}

const STATUS_DONE: Partial<Record<BookingStatus, string>> = { Confirmed: 'booking confirmed', Collected: 'sample collected', Completed: 'visit completed' }

function BookingRow({ b, busy, onUpdate }: { b: DeskBooking; busy: boolean; onUpdate: (u: Omit<DeskUpdate, 'name'>) => void }) {
  const confirm = useConfirm()
  const pay = async () => {
    const ok = await confirm({
      title: `Record payment of ${fmt(b.total)}?`,
      message: (
        <>
          <strong>{b.patientName || 'Unnamed patient'}</strong> · {b.name} · {b.paymentMethod || 'Cash'}
          <br />
          This creates and submits a Sales Invoice and a Payment Entry in the ERP.
        </>
      ),
      confirmLabel: 'Mark as paid',
    })
    if (ok) onUpdate({ paymentStatus: 'Paid' })
  }
  const unpay = async () => {
    const ok = await confirm({
      tone: 'danger',
      title: 'Mark as unpaid?',
      message: `This cancels invoice ${b.invoice || ''} and its payment in the ERP. Use it only if the payment was recorded by mistake.`,
      confirmLabel: 'Cancel invoice',
      cancelLabel: 'Keep as paid',
    })
    if (ok) onUpdate({ paymentStatus: 'Unpaid' })
  }
  const cancel = async () => {
    const ok = await confirm({
      tone: 'danger',
      title: 'Cancel this booking?',
      message: (
        <>
          <strong>{b.patientName || 'Unnamed patient'}</strong> · {b.name}
          <br />
          {b.slot}. A cancelled booking can't be reopened, and the patient will no longer be able to look up reports for it.
        </>
      ),
      confirmLabel: 'Cancel booking',
      cancelLabel: 'Keep booking',
    })
    if (ok) onUpdate({ status: 'Cancelled' })
  }
  const closed = b.status === 'Cancelled' || b.status === 'Completed'
  const paid = b.paymentStatus === 'Paid'
  const who = [b.age != null ? `${b.age}` : '', b.gender].filter(Boolean).join(' · ')

  return (
    <div className={`desk-row ${b.status === 'Cancelled' ? 'is-cancelled' : ''}`}>
      <div className="desk-patient min0">
        <div className="row-start gap-8 wrap">
          <span className="fw700 lg">{b.patientName || 'Unnamed patient'}</span>
          {who && <span className="muted small">{who}</span>}
        </div>
        <div className="muted xsmall row-start gap-8 wrap">
          <span className="mono">{b.name}</span>
          {b.mobile && (
            <a href={`tel:${b.mobile}`} className="desk-tel">
              <Icon name="phone" size={13} /> {b.mobile}
            </a>
          )}
        </div>
      </div>

      <div className="desk-tests min0">
        <div className="chip-row tight">
          {b.items.map((i) => (
            <span key={i} className="tag tag-muted">
              {i}
            </span>
          ))}
        </div>
        {b.maxFastingHours > 0 && <span className="tag tag-fast">Fasting {b.maxFastingHours} hrs</span>}
      </div>

      <div className="desk-meta">
        <span className={`tag fw700 st ${STATUS_TAG[b.status]}`}>{b.status}</span>
        <span className={`erp-status ${b.erpStatus === 'Draft' ? 'is-draft' : ''}`} title="Sales Order status in the ERP">
          ERP · {b.erpStatus}
        </span>
        <span className="small">
          Reports{' '}
          <strong>
            {b.reportsReady}/{b.reportsTotal}
          </strong>
        </span>
        {b.sampleCollection && (
          <a href={b.sampleCollectionUrl} target="_blank" rel="noreferrer" className="xsmall" title="Open the Sample Collection in the ERP">
            {b.sampleCollection} · {b.sampleCollectionStatus}
          </a>
        )}
      </div>

      <div className="desk-pay">
        <span className="fw700">{fmt(b.total)}</span>
        <select
          className="select desk-mode"
          aria-label={`Mode of payment for ${b.name}`}
          value={(PAYMENT_METHODS as readonly string[]).includes(b.paymentMethod) ? b.paymentMethod : ''}
          disabled={busy || b.status === 'Cancelled' || paid}
          title={paid ? 'Mark unpaid first to change how it was paid' : 'How the patient pays'}
          onChange={(e) => e.target.value && onUpdate({ paymentMethod: e.target.value as (typeof PAYMENT_METHODS)[number] })}
        >
          <option value="" disabled>
            {b.paymentMethod || 'Mode…'}
          </option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <button
          type="button"
          className={`tag-btn ${paid ? 'is-on' : ''}`}
          aria-pressed={paid}
          disabled={busy || b.status === 'Cancelled'}
          title={paid ? 'Mark as unpaid (cancels the invoice)' : `Mark as paid: creates the invoice and payment by ${b.paymentMethod || 'cash'}`}
          onClick={paid ? unpay : pay}
        >
          {paid ? 'Paid' : 'Unpaid'}
        </button>
        {b.invoice && (
          <a href={b.invoiceUrl} target="_blank" rel="noreferrer" className="desk-invoice" title="Open the invoice in the ERP">
            {b.invoice}
            {b.invoiceStatus && b.invoiceStatus !== 'Paid' && <span className="amber"> · {b.invoiceStatus}</span>}
          </a>
        )}
      </div>

      <div className="desk-actions">
        {!closed &&
          (NEXT[b.status] ?? []).map((n, i) => (
            <button key={n.to} type="button" className={`btn btn-sm ${i === 0 ? 'btn-primary' : 'btn-outline'}`} disabled={busy} onClick={() => onUpdate({ status: n.to })}>
              {n.label}
            </button>
          ))}
        {!closed && (
          <button
            type="button"
            className="link-btn muted-link small"
            disabled={busy}
            onClick={cancel}
          >
            Cancel
          </button>
        )}
        <a href={b.deskUrl} target="_blank" rel="noreferrer" className="desk-erp" title="Open in ERP">
          <Icon name="external" size={15} />
          <span className="sr-only">Open {b.name} in ERP</span>
        </a>
      </div>
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Icon } from '@/components/Icon'
import { PageHeader } from '@/components/PageHeader'
import { useMutation } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { Alert } from '@/components/feedback'
import { ChoiceCard, Field, FormError, Segmented, useCartToggle, usePriceBits } from '@/components/ui'
import { createBooking, type BookingInput } from '@/functions/booking'
import { fmt, plural, type CartLine } from '@/lib/format'
import type { BookingResult, LabSettings, Slot } from '@/lib/types'
import { useLab, useSettings } from '@/store/LabStore'

const searchSchema = z.object({
  // Optional (not defaulted) so /cart is already the canonical URL; defaults applied below.
  step: z.coerce.number().int().min(1).max(3).optional().catch(undefined),
})

export const Route = createFileRoute('/cart')({
  validateSearch: (s) => searchSchema.parse(s),
  head: () => ({ meta: [{ title: 'Your booking · Pathology Lab' }, { name: 'robots', content: 'noindex' }] }),
  component: BookingPage,
})

const STEP_LABELS = ['Review tests', 'Visit time', 'Patient details']

// Recorded on the booking so the front desk knows what to expect. Payment itself happens at the lab.
const PAY_MODES = [
  { k: 'cash', title: 'Cash', sub: 'At the front desk' },
  { k: 'qr', title: 'QR / Wallet', sub: 'Fonepay, eSewa or Khalti' },
  { k: 'card', title: 'Card', sub: 'Debit or credit card' },
] as const
type PayMode = (typeof PAY_MODES)[number]['k']
const NEXT_LABELS = ['Choose visit time', 'Add patient details']
type Gender = 'F' | 'M' | 'O'
type PatientForm = { name: string; age: string; mobile: string; email: string }
type PatientErrors = Partial<Record<keyof PatientForm, string>>

// Same rules as pathology_lab.services.booking.validate_booking_input, so mistakes show next to the field.
const MOBILE_RE = /^9[78]\d{8}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validatePatient(p: PatientForm): PatientErrors {
  const e: PatientErrors = {}
  if (p.name.trim().length < 2) e.name = "Enter the patient's full name."
  if (!MOBILE_RE.test(p.mobile)) e.mobile = p.mobile ? 'Enter a 10-digit mobile number starting with 98 or 97.' : 'Enter a mobile number.'
  if (p.age && !(Number(p.age) >= 0 && Number(p.age) <= 120)) e.age = 'Enter an age between 0 and 120.'
  if (p.email.trim() && !EMAIL_RE.test(p.email.trim())) e.email = 'Check the email address.'
  return e
}

/** Upcoming visit days, computed in the lab's time zone so server and browser agree. */
function useUpcomingDates(s: LabSettings) {
  return useMemo(() => {
    const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: s.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    const [y, m, d] = ymd.split('-').map(Number)
    return Array.from({ length: s.bookingDaysAhead }, (_, i) => {
      const date = new Date(Date.UTC(y, m - 1, d + i + 1))
      const f = (o: Intl.DateTimeFormatOptions) => date.toLocaleDateString('en-GB', { timeZone: 'UTC', ...o })
      return {
        iso: date.toISOString().slice(0, 10),
        /** English weekday name, the key of settings.slotsByDay */
        weekday: date.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long' }),
        dow: i === 0 ? 'Tmrw' : f({ weekday: 'short' }),
        day: date.getUTCDate(),
        mon: f({ month: 'short' }),
        full: f({ weekday: 'long', day: 'numeric', month: 'short' }),
      }
    })
  }, [s.timeZone, s.bookingDaysAhead])
}

function BookingPage() {
  const search = Route.useSearch()
  const step = search.step ?? 1
  const navigate = Route.useNavigate()
  const goHome = useNavigate()
  const settings = useSettings()
  const { cartLines, clearCart } = useLab()
  const toggleCart = useCartToggle()
  const dates = useUpcomingDates(settings)
  // Only the slots the lab runs on that weekday (the server checks the same thing).
  const slotsOn = (weekday: string): Slot[] => settings.slotsByDay?.[weekday] ?? settings.slots

  const [dateIdx, setDateIdx] = useState(() =>
    Math.max(
      0,
      dates.findIndex((d) => slotsOn(d.weekday).length > 0),
    ),
  )
  const [slotIdx, setSlotIdx] = useState(0)
  const [gender, setGender] = useState<Gender>('F')
  const [pay, setPay] = useState<PayMode>('cash')
  const [patient, setPatient] = useState<PatientForm>({ name: '', age: '', mobile: '', email: '' })
  const [touched, setTouched] = useState<Partial<Record<keyof PatientForm, boolean>>>({})
  const [booked, setBooked] = useState<BookingResult | null>(null)

  const setStep = (n: number) => navigate({ search: (prev) => ({ ...prev, step: n }), resetScroll: true })

  // Estimate shown while choosing; Frappe re-prices everything when the booking is created.
  const sub = cartLines.reduce((a, l) => a + l.price, 0)
  const mrpTotal = cartLines.reduce((a, l) => a + l.mrp, 0)
  const discount = settings.showDiscounts ? mrpTotal - sub : 0
  const total = sub
  const maxFast = Math.max(0, ...cartLines.map((l) => l.fast))
  const fastingNote = `Some tests need ${maxFast} hours of fasting. Choose an early morning slot.`
  const date = dates[Math.min(dateIdx, dates.length - 1)]
  const slots = date ? slotsOn(date.weekday) : []
  const slot: Slot | undefined = slots[Math.min(slotIdx, slots.length - 1)]
  const errors = validatePatient(patient)
  const shown = (k: keyof PatientForm) => (touched[k] ? errors[k] : undefined)
  const blur = (k: keyof PatientForm) => () => setTouched((t) => ({ ...t, [k]: true }))
  // Each step needs the one before it.
  const canNext = cartLines.length > 0 && (step < 2 || !!slot)

  // A new day has its own slots: preselect a fasting-friendly one when the tests need fasting.
  useEffect(() => {
    const fastIdx = maxFast > 0 ? slots.findIndex((s) => s.goodForFasting) : -1
    setSlotIdx(Math.max(0, fastIdx))
  }, [dateIdx])

  const book = useMutation({
    mutationFn: (data: BookingInput) => createBooking({ data }),
    onSuccess: (res) => {
      setBooked(res)
      clearCart()
      // The booking is done: /cart without ?step, so a refresh doesn't land on an empty step 3.
      navigate({ search: {}, replace: true })
      window.scrollTo(0, 0)
    },
  })

  const next = () => {
    if (!canNext) return
    if (step < 3) return setStep(step + 1)
    if (!slot) return setStep(2)
    if (Object.keys(errors).length) return setTouched({ name: true, age: true, mobile: true, email: true })
    book.mutate({
      items: cartLines.map((l) => l.id),
      collectionDate: date.iso,
      slot: slot.label,
      patientName: patient.name,
      age: patient.age,
      gender,
      mobile: patient.mobile,
      email: patient.email,
      payment: pay,
    })
  }

  if (booked) {
    const when = dates.find((d) => d.iso === booked.collectionDate)?.full ?? booked.collectionDate
    return (
      <div className="container page page-cart">
        <div className="card confirm">
          <div className="confirm-check">
            <Icon name="check" size={28} strokeWidth={2.4} />
          </div>
          <h1 className="display h1-confirm">Booking received</h1>
          <div className="body-ink">
            Booking ID <strong>{booked.bookingId}</strong>. The lab will confirm your visit. Keep this ID with your phone number to download reports.
          </div>
          <div className="confirm-summary">
            <div>
              <strong>Lab visit</strong> · {when}, {booked.slot}
            </div>
            <div className="muted">
              {plural(booked.itemCount, 'item')} · Total {fmt(booked.total)} · Pay at the lab by {PAY_MODES.find((m) => m.k === pay)?.title.toLowerCase()}
            </div>
            {booked.maxFastingHours > 0 && <div className="amber fw600">Some tests need {booked.maxFastingHours} hours of fasting before your visit.</div>}
          </div>
          <div className="confirm-bring">
            <div className="fw700">When you come in</div>
            <ul>
              <li>
                Show booking ID <strong>{booked.bookingId}</strong> at the front desk.
              </li>
              {booked.maxFastingHours > 0 ? (
                <li>Don't eat for {booked.maxFastingHours} hours before your visit. Plain water is fine.</li>
              ) : (
                <li>No fasting needed. Eat and drink as usual.</li>
              )}
              <li>Bring any doctor's prescription and a list of medicines you take.</li>
              <li>
                {settings.addressFull || settings.address}
                {settings.mapsUrl && (
                  <>
                    {' · '}
                    <a href={settings.mapsUrl} target="_blank" rel="noreferrer">
                      Directions
                    </a>
                  </>
                )}
              </li>
            </ul>
          </div>
          <div className="btn-row no-print">
            <button type="button" className="btn btn-primary btn-md" onClick={() => window.print()}>
              <Icon name="printer" size={16} /> Print or save slip
            </button>
            <Link to="/reports" className="btn btn-outline btn-md">
              Where to find reports
            </Link>
            <button type="button" className="link-btn muted-link" onClick={() => goHome({ to: '/' })}>
              Back to home
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      <PageHeader eyebrow="Book a test" title="Your booking" lede="Review your tests, pick a time to visit the lab, then add patient details. You pay at the lab." />
      <div className="container page page-cart">
        <ol className="steps">
          {STEP_LABELS.map((label, i) => {
            const n = i + 1
            const state = step === n ? 'is-current' : step > n ? 'is-done' : ''
            return (
              <li key={label}>
                <button type="button" className={`step ${state}`} aria-current={step === n ? 'step' : undefined} onClick={() => (n <= step || canNext) && setStep(n)}>
                  <span className="step-dot">{step > n ? '✓' : n}</span>
                  {label}
                </button>
              </li>
            )
          })}
        </ol>

        <div className="split">
          <div className="split-main stack-16">
            {step === 1 && <ReviewStep lines={cartLines} onRemove={toggleCart} />}

            {step === 2 && (
              <>
                <Alert tone="info" title="Lab visit">
                  Visit us at {settings.addressFull || settings.address}
                </Alert>

                <div className="stack-10">
                  <div className="fw700">Pick a day</div>
                  <div className="date-scroll">
                    {dates.map((d, i) => {
                      const closed = slotsOn(d.weekday).length === 0
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          className={`date-btn ${dateIdx === i ? 'is-on' : ''} ${closed ? 'is-closed' : ''}`}
                          aria-pressed={dateIdx === i}
                          disabled={closed}
                          title={closed ? 'No visits this day' : undefined}
                          onClick={() => setDateIdx(i)}
                        >
                          <span className="date-dow">{d.dow}</span>
                          <span className="date-day">{d.day}</span>
                          <span className="date-mon">{closed ? 'Closed' : d.mon}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="stack-10">
                  <div className="fw700">Pick a time</div>
                  {maxFast > 0 && (
                    <Alert tone="warning" title="Fasting needed">
                      {fastingNote}
                    </Alert>
                  )}
                  {slots.length === 0 ? (
                    <div className="empty empty-sm">
                      <div className="fw700">No visit times on {date?.full ?? 'this day'}</div>
                      <div className="muted small">
                        Pick another day, or call{' '}
                        <a href={`tel:${settings.phone}`} className="fw700">
                          {settings.phoneLabel || settings.phone}
                        </a>{' '}
                        to book.
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-160 gap-8">
                      {slots.map((s, i) => (
                        <button
                          key={s.label}
                          type="button"
                          className={`slot-btn ${slotIdx === i ? 'is-on' : ''} ${maxFast > 0 && s.goodForFasting ? 'is-fasting' : ''}`}
                          aria-pressed={slotIdx === i}
                          onClick={() => setSlotIdx(i)}
                        >
                          <span className="fw700">{s.label}</span>
                          <span className="xxsmall">{s.goodForFasting ? 'Good for fasting tests' : ''}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div className="card form-grid">
                  <div className="form-title">
                    <Icon name="shield" size={18} />
                    Patient details
                  </div>
                  <Field label="Full name" error={shown('name')}>
                    <input
                      className="input"
                      autoComplete="name"
                      placeholder="As on ID"
                      aria-invalid={!!shown('name')}
                      value={patient.name}
                      onBlur={blur('name')}
                      onChange={(e) => setPatient({ ...patient, name: e.target.value })}
                    />
                  </Field>
                  <Field
                    label={
                      <span>
                        Age <span className="field-optional">optional</span>
                      </span>
                    }
                    error={shown('age')}
                  >
                    <input
                      className="input"
                      inputMode="numeric"
                      placeholder="Years"
                      aria-invalid={!!shown('age')}
                      value={patient.age}
                      onBlur={blur('age')}
                      onChange={(e) => setPatient({ ...patient, age: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                    />
                  </Field>
                  <div className="field">
                    Gender
                    <Segmented
                      className="seg-lg"
                      value={gender}
                      onChange={setGender}
                      options={[
                        ['F', 'Female'],
                        ['M', 'Male'],
                        ['O', 'Other'],
                      ]}
                    />
                  </div>
                  <Field label="Mobile number" error={shown('mobile')} hint="You'll need this number with your booking ID to get reports.">
                    <div className="input-group">
                      <span className="input-prefix">+977</span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        maxLength={10}
                        placeholder="98XXXXXXXX"
                        aria-invalid={!!shown('mobile')}
                        value={patient.mobile}
                        onBlur={blur('mobile')}
                        onChange={(e) => setPatient({ ...patient, mobile: e.target.value.replace(/\D/g, '') })}
                      />
                    </div>
                  </Field>
                  <Field
                    label={
                      <span>
                        Email <span className="field-optional">optional</span>
                      </span>
                    }
                    error={shown('email')}
                  >
                    <input
                      className="input"
                      type="email"
                      autoComplete="email"
                      placeholder="name@example.com"
                      aria-invalid={!!shown('email')}
                      value={patient.email}
                      onBlur={blur('email')}
                      onChange={(e) => setPatient({ ...patient, email: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="stack-10">
                  <div>
                    <div className="fw700 lg">How will you pay at the lab?</div>
                    <div className="muted small">Nothing is charged online. We only note it so the front desk is ready.</div>
                  </div>
                  <div className="grid grid-160 gap-12" role="radiogroup" aria-label="Mode of payment">
                    {PAY_MODES.map((m) => (
                      <ChoiceCard key={m.k} title={m.title} sub={m.sub} on={pay === m.k} onClick={() => setPay(m.k)} />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <aside className="summary-box">
            <div className="fw700 lg2">Summary</div>
            <div className="row-between body-ink">
              <span>
                {plural(cartLines.length, 'item')}
                {discount > 0 ? ' (MRP)' : ''}
              </span>
              <span>{fmt(discount > 0 ? mrpTotal : sub)}</span>
            </div>
            {discount > 0 && (
              <div className="row-between savings">
                <span>Discount</span>
                <span>− {fmt(discount)}</span>
              </div>
            )}
            <div className="row-between summary-total">
              <span>Total</span>
              <span>{fmt(total)}</span>
            </div>
            {step >= 2 && slot && date && (
              <div className="summary-when small">
                <Icon name="calendar" size={15} />
                {date.full}, {slot.label}
              </div>
            )}
            {step === 3 && <FormError error={book.error} title="Booking not completed" />}
            <button type="button" className="btn btn-primary btn-lg" disabled={!canNext || book.isPending} onClick={next}>
              {cartLines.length === 0
                ? 'Add a test to continue'
                : !canNext
                  ? 'Pick a visit time'
                  : step < 3
                    ? NEXT_LABELS[step - 1]
                    : book.isPending
                      ? 'Booking…'
                      : `Confirm booking · ${fmt(total)}`}
            </button>
            {step > 1 && (
              <button type="button" className="link-btn muted-link" onClick={() => setStep(step - 1)}>
                ← Back
              </button>
            )}
          </aside>
        </div>
      </div>
    </>
  )
}

function ReviewStep({ lines, onRemove }: { lines: CartLine[]; onRemove: (id: string) => void }) {
  return (
    <>
      {lines.length === 0 ? (
        <div className="empty">
          <div className="fw700 xl">Your cart is empty</div>
          <Link to="/tests" className="btn btn-primary btn-md">
            Find tests
          </Link>
        </div>
      ) : (
        <div className="card list-card">
          {lines.map((l) => (
            <ReviewLine key={l.id} line={l} onRemove={onRemove} />
          ))}
        </div>
      )}
      <Link to="/tests" className="btn btn-outline btn-md self-start">
        + Add more tests
      </Link>
    </>
  )
}

function ReviewLine({ line: l, onRemove }: { line: CartLine; onRemove: (id: string) => void }) {
  const p = usePriceBits(l.mrp, l.price)
  return (
    <div className="cart-line">
      <div className="cart-line-main">
        <div className="fw700">{l.name}</div>
        <div className="muted xsmall">{l.sub}</div>
      </div>
      <div className="price-line">
        {p.mrpFmt && <s className="mrp xsmall">{p.mrpFmt}</s>}
        <span className="fw700">{p.priceFmt}</span>
      </div>
      <button type="button" className="link-btn" onClick={() => onRemove(l.id)}>
        Remove
      </button>
    </div>
  )
}

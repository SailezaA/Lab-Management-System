import { Alert, useToast } from '@/components/feedback'
import { useState, type FormEvent } from 'react'
import { Icon } from '@/components/Icon'
import { PageHeader } from '@/components/PageHeader'
import { useMutation } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Field, FormError } from '@/components/ui'
import { lookupReports } from '@/functions/reports'
import type { ReportLookup } from '@/lib/types'

export const Route = createFileRoute('/reports')({
  head: () => ({ meta: [{ title: 'Download reports · Pathology Lab' }, { name: 'robots', content: 'noindex' }] }),
  component: ReportsPage,
})

function ReportsPage() {
  const [mobile, setMobile] = useState('')
  const [bookingId, setBookingId] = useState('')
  const lookup = useMutation({ mutationFn: (data: { mobile: string; bookingId: string }) => lookupReports({ data }) })
  const result: ReportLookup | undefined = lookup.data
  const toast = useToast()
  const [downloading, setDownloading] = useState<string | null>(null)

  // Download in place so an error shows as a message here instead of a bare text page.
  // Without JavaScript the form still posts and the browser downloads the PDF itself.
  const download = async (e: FormEvent<HTMLFormElement>, id: string, name: string) => {
    e.preventDefault()
    setDownloading(id)
    try {
      const res = await fetch(e.currentTarget.action, { method: 'POST', body: new FormData(e.currentTarget) })
      if (!res.ok || !res.headers.get('content-type')?.includes('pdf')) throw new Error((await res.text()) || 'This report is not available yet.')
      const filename = /filename="?([^";]+)"?/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? `${id}.pdf`
      const url = URL.createObjectURL(await res.blob())
      const a = Object.assign(document.createElement('a'), { href: url, download: filename })
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      toast.success('Report downloaded', { description: name })
    } catch (err) {
      toast.error("Couldn't download the report", { description: err instanceof Error ? err.message : 'Please try again.' })
    } finally {
      setDownloading(null)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    lookup.mutate({ mobile, bookingId })
  }

  return (
    <>
      <PageHeader
        eyebrow="Patient reports"
        title="Download your reports"
        lede="Enter the phone number you booked with and the booking ID from your confirmation. Each report appears here as soon as the lab releases it."
      />
      <div className="container container-narrow page page-reports">
        {!result ? (
          <form className="card reports-form" onSubmit={submit}>
            <Field label="Phone number">
              <input
                className="input input-lg"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="98XXXXXXXX"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
              />
            </Field>
            <Field label="Booking ID">
              <input className="input input-lg" placeholder="SAL-ORD-2026-00001" value={bookingId} onChange={(e) => setBookingId(e.target.value.toUpperCase())} />
            </Field>
            <button type="submit" className="btn btn-primary btn-lg" disabled={lookup.isPending}>
              {lookup.isPending ? 'Looking up…' : 'Get reports'}
            </button>
            <div className="field-wide">
              <FormError error={lookup.error} title="No reports found" />
            </div>
          </form>
        ) : (
          <>
            <div className="row-between wrap gap-12">
              <div>
                <div className="fw700 xl">{result.patient}</div>
                <div className="muted small">
                  Booking {result.bookingId} · Visit {result.collectedOn}
                </div>
              </div>
              <button type="button" className="link-btn" onClick={() => lookup.reset()}>
                Look up another
              </button>
            </div>
            <div className="card list-card">
              {result.reports.map((r) => (
                <div key={r.id ?? r.name} className="cart-line">
                  <div className="cart-line-main">
                    <div className="fw700">{r.name}</div>
                    <div className="muted xsmall">{r.date}</div>
                  </div>
                  <ReportTag state={r.state} />
                  {r.ready && r.id ? (
                    // POST keeps the phone number out of URLs and server logs.
                    <form method="post" action={`/api/reports/${encodeURIComponent(r.id)}`} onSubmit={(e) => download(e, r.id!, r.name)}>
                      <input type="hidden" name="mobile" value={mobile} />
                      <input type="hidden" name="bookingId" value={result.bookingId} />
                      <button type="submit" className="btn btn-md btn-primary" disabled={downloading === r.id}>
                        {downloading === r.id ? 'Preparing…' : 'Download PDF'}
                      </button>
                    </form>
                  ) : (
                    <button type="button" className="btn btn-md btn-inert" disabled>
                      {r.state === 'awaiting' ? 'Not started' : 'Not ready'}
                    </button>
                  )}
                </div>
              ))}
            </div>
            {result.reports.some((r) => !r.ready) && (
              <Alert tone="info" title="Some reports are still in progress">
                They appear here once the lab releases them. Check back later with the same details.
              </Alert>
            )}
          </>
        )}
        <div className="row-start gap-8 muted xsmall">
          <Icon name="lock" size={14} />
          Your phone number is only used to match the booking and is never shown in links.
        </div>
      </div>
    </>
  )
}

/** Three states: sample not collected yet, results in progress, or the report is released. */
function ReportTag({ state }: { state: 'awaiting' | 'processing' | 'ready' }) {
  if (state === 'ready') return <span className="tag fw700 tag-nofast">Ready</span>
  if (state === 'awaiting') return <span className="tag fw700 tag-muted">Awaiting sample</span>
  return <span className="tag fw700 tag-fast">Processing</span>
}

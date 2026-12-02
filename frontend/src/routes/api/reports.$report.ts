import { createFileRoute } from '@tanstack/react-router'
import { frappeFetch, toFrappeError } from '@/server/frappe'

// Streams a released report PDF (the booking's Diagnostic Report, or a Lab Test for older bookings) from Frappe.
// Frappe re-checks the booking ID + mobile pair and that the report is released.
export const Route = createFileRoute('/api/reports/$report')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const form = await request.formData()
        const mobile = String(form.get('mobile') ?? '').slice(0, 16)
        const bookingId = String(form.get('bookingId') ?? '').slice(0, 30)
        if (!mobile || !bookingId) return new Response('Missing phone number or booking ID', { status: 400 })

        const res = await frappeFetch('pathology_lab.api.reports.download', {
          args: { mobile, booking_id: bookingId, report: params.report },
          timeoutMs: 30_000, // PDF rendering is slow
        })
        if (!res.ok || !res.headers.get('content-type')?.includes('pdf')) {
          const err = res.ok ? null : await toFrappeError(res, 'reports.download')
          return new Response(err?.message ?? 'This report is not available yet.', {
            status: res.ok ? 502 : res.status,
            headers: { 'content-type': 'text/plain; charset=utf-8' },
          })
        }
        const filename = /filename="?([^";]+)"?/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? `${params.report}.pdf`
        return new Response(res.body, {
          headers: {
            'content-type': 'application/pdf',
            'content-disposition': `attachment; filename="${filename.replace(/[^\w.-]/g, '_')}"`,
            'cache-control': 'private, no-store',
          },
        })
      },
    },
  },
})

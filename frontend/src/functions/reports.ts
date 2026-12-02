import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { ReportLookup } from '@/lib/types'
import { frappeCall } from '@/server/frappe'

export const reportLookupSchema = z.object({
  mobile: z.string().trim().min(10, 'Enter the 10-digit phone number from your booking.').max(16),
  bookingId: z.string().trim().min(5, 'Enter the booking ID from your booking slip.').max(30),
})

export const lookupReports = createServerFn({ method: 'POST' })
  .validator((input: unknown) => reportLookupSchema.parse(input))
  .handler(({ data }) =>
    frappeCall<ReportLookup>('pathology_lab.api.reports.lookup', {
      http: 'POST',
      args: { mobile: data.mobile, booking_id: data.bookingId },
    }),
  )

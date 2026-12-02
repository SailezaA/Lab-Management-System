import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { BookingStatus, DeskDay, PaymentStatus } from '@/lib/types'
import { frappeCall } from '@/server/frappe'
import { asStaff } from '@/server/staff'

export const BOOKING_STATUSES = ['Requested', 'Confirmed', 'Collected', 'Completed', 'Cancelled'] as const satisfies readonly BookingStatus[]

const listSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  status: z.enum(BOOKING_STATUSES).optional(),
  q: z.string().trim().max(80).optional(),
})
export type DeskArgs = z.infer<typeof listSchema>

/** One day's lab visits (or, with q, matching bookings on any day). */
export const listBookings = createServerFn({ method: 'GET' })
  .validator((input: unknown) => listSchema.parse(input))
  .handler(({ data }) => asStaff((auth) => frappeCall<DeskDay>('pathology_lab.api.desk.list_bookings', { auth, args: { date: data.date, status: data.status, q: data.q || undefined } })))

const updateSchema = z.object({
  name: z.string().min(1).max(140),
  status: z.enum(BOOKING_STATUSES).optional(),
  paymentStatus: z.enum(['Unpaid', 'Paid']).optional(),
  paymentMethod: z.enum(['Cash', 'QR / Wallet', 'Card']).optional(),
})
export const PAYMENT_METHODS = ['Cash', 'QR / Wallet', 'Card'] as const
export type DeskUpdate = z.infer<typeof updateSchema>

export interface DeskUpdateResult {
  name: string
  status: BookingStatus
  paymentStatus: PaymentStatus
  paymentMethod: string
  erpStatus: string
  invoice: string
  /** Sample Collection healthcare made from the paid invoice; the lab collects and enters results from there. */
  sampleCollection: string
  sampleCollectionUrl: string
  /** Why there is no Sample Collection for a paid booking, e.g. no patient on it. */
  note: string
}

export const updateBooking = createServerFn({ method: 'POST' })
  .validator((input: unknown) => updateSchema.parse(input))
  .handler(({ data }) =>
    asStaff((auth) =>
      frappeCall<DeskUpdateResult>('pathology_lab.api.desk.update_booking', {
        auth,
        http: 'POST',
        args: { name: data.name, status: data.status, payment_status: data.paymentStatus, payment_method: data.paymentMethod },
      }),
    ),
  )

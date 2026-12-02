import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { BookingResult } from '@/lib/types'
import { frappeCall } from '@/server/frappe'

// Prices are deliberately absent: Frappe prices every item itself.
export const bookingInputSchema = z.object({
  items: z.array(z.string().max(60)).min(1, 'Add at least one test to book.').max(30),
  collectionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.string().min(1).max(60),
  patientName: z.string().trim().min(2, "Enter the patient's full name.").max(140),
  age: z.string().trim().max(3).optional(),
  gender: z.enum(['F', 'M', 'O']),
  mobile: z.string().trim().regex(/^9[78]\d{8}$/, 'Enter a valid 10-digit mobile number, e.g. 98XXXXXXXX.'),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email or leave it empty.')]).optional(),
  /** How the patient plans to pay at the lab. Only recorded; nothing is charged online. */
  payment: z.enum(['cash', 'qr', 'card']),
})
export type BookingInput = z.infer<typeof bookingInputSchema>

export const createBooking = createServerFn({ method: 'POST' })
  .validator((input: unknown) => bookingInputSchema.parse(input))
  .handler(({ data }) =>
    frappeCall<BookingResult>('pathology_lab.api.booking.create_booking', {
      http: 'POST',
      args: {
        items: data.items,
        collection_date: data.collectionDate,
        slot: data.slot,
        patient_name: data.patientName,
        age: data.age || null,
        gender: data.gender,
        mobile: data.mobile,
        email: data.email || null,
        payment: data.payment,
      },
    }),
  )

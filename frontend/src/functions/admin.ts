import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { PricingRow } from '@/lib/types'
import { frappeCall } from '@/server/frappe'
import { asStaff } from '@/server/staff'

export const listPricing = createServerFn({ method: 'GET' })
  .validator((input: unknown) => z.string().max(80).optional().parse(input))
  .handler(({ data }) => asStaff((auth) => frappeCall<PricingRow[]>('pathology_lab.api.admin.list_pricing', { auth, args: { filter: data || undefined } })))

const changeSchema = z.object({
  name: z.string().min(1).max(140),
  mrp: z.number().min(0).max(1_000_000).optional(),
  price: z.number().min(0).max(1_000_000).optional(),
  listed: z.boolean().optional(),
})
export type PricingChange = z.infer<typeof changeSchema>

export const updatePricing = createServerFn({ method: 'POST' })
  .validator((input: unknown) => z.array(changeSchema).min(1).max(500).parse(input))
  .handler(({ data }) =>
    asStaff((auth) => frappeCall<{ saved: number }>('pathology_lab.api.admin.update_pricing', { auth, http: 'POST', args: { changes: data } })),
  )

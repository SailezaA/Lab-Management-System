import { z } from 'zod'

const schema = z.object({
  FRAPPE_URL: z.string().url(),
  FRAPPE_SITE: z.string().optional(),
  FRAPPE_API_KEY: z.string().min(1),
  FRAPPE_API_SECRET: z.string().min(1),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
})

let cached: z.infer<typeof schema> | undefined

/** Server-only configuration. Read lazily so a missing var fails the request, not the import. */
export function env() {
  if (!cached) {
    const parsed = schema.safeParse(process.env)
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
      throw new Error(`Invalid server environment (${issues}). See frontend/.env.example.`)
    }
    cached = { ...parsed.data, FRAPPE_SITE: parsed.data.FRAPPE_SITE || undefined }
  }
  return cached
}

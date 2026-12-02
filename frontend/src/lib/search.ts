import { z } from 'zod'
import type { LabTest } from './types'

export const PRICE_STEP = 100
export const MAX_COMPARE = 3

/** Tests suggested on the home page and in the empty search box (shown only if listed). */
export const POPULAR_IDS = ['cbc', 'hba1c', 'tft', 'lipid']

/** Price slider bounds, rounded to PRICE_STEP, from what is actually listed. */
export function priceRange(tests: LabTest[]) {
  if (!tests.length) return { min: 0, max: PRICE_STEP }
  const prices = tests.map((t) => t.price)
  const min = Math.floor(Math.min(...prices) / PRICE_STEP) * PRICE_STEP
  const max = Math.ceil(Math.max(...prices) / PRICE_STEP) * PRICE_STEP
  return { min, max: Math.max(max, min + PRICE_STEP) }
}

/** Sample types offered by listed tests, most common first. */
export function sampleTypes(tests: LabTest[]) {
  const counts = new Map<string, number>()
  for (const t of tests) if (t.sample) counts.set(t.sample, (counts.get(t.sample) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k)
}

export const SORTS = ['relevance', 'price-asc', 'price-desc', 'discount'] as const
export type SortKey = (typeof SORTS)[number]

/**
 * /tests search params. Everything is optional so URLs stay short; `.catch` turns a
 * malformed value into "not set" instead of an error page.
 */
export const testsSearchSchema = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  cat: z.string().max(40).optional().catch(undefined),
  maxPrice: z.coerce.number().int().min(0).max(1_000_000).optional().catch(undefined),
  fast: z.enum(['yes', 'no']).optional().catch(undefined),
  sample: z.string().trim().min(1).max(30).optional().catch(undefined),
  sort: z.enum(SORTS).optional().catch(undefined),
  view: z.enum(['cards', 'rows']).optional().catch(undefined),
})
export type TestsSearch = z.infer<typeof testsSearchSchema>

/** Args for pathology_lab.api.catalog.search_tests. */
export const searchArgsSchema = z.object({
  q: z.string().max(80).default(''),
  category: z.string().max(40).default('All'),
  maxPrice: z.number().int().min(0).max(1_000_000).optional(),
  fasting: z.enum(['any', 'yes', 'no']).default('any'),
  sample: z.string().max(30).default('any'),
  sort: z.enum(SORTS).default('relevance'),
})
export type SearchArgs = z.input<typeof searchArgsSchema>

export function toSearchArgs(s: TestsSearch): SearchArgs {
  return {
    q: s.q ?? '',
    category: s.cat ?? 'All',
    maxPrice: s.maxPrice,
    fasting: s.fast ?? 'any',
    sample: s.sample ?? 'any',
    sort: s.sort ?? 'relevance',
  }
}

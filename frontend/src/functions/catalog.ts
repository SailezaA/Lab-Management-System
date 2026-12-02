import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { searchArgsSchema } from '@/lib/search'
import type { Catalog, SearchResult, TestDetail } from '@/lib/types'
import { FrappeError, frappeCall } from '@/server/frappe'

/** Settings, categories, conditions, listed tests and packages — one cacheable payload. */
export const getCatalog = createServerFn({ method: 'GET' }).handler(() => frappeCall<Catalog>('pathology_lab.api.catalog.get_catalog'))

export const searchTests = createServerFn({ method: 'GET' })
  .validator((input: unknown) => searchArgsSchema.parse(input))
  .handler(({ data }) =>
    frappeCall<SearchResult>('pathology_lab.api.catalog.search_tests', {
      args: {
        q: data.q,
        category: data.category,
        max_price: data.maxPrice,
        fasting: data.fasting,
        sample: data.sample,
        sort: data.sort,
      },
    }),
  )

export const getTest = createServerFn({ method: 'GET' })
  .validator((input: unknown) => z.string().trim().min(1).max(60).parse(input))
  .handler(async ({ data }) => {
    try {
      return await frappeCall<TestDetail>('pathology_lab.api.catalog.get_test', { args: { slug: data } })
    } catch (err) {
      if (err instanceof FrappeError && err.isNotFound) throw notFound()
      throw err
    }
  })

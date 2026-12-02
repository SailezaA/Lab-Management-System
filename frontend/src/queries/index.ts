import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { listPricing } from '@/functions/admin'
import { listBookings, type DeskArgs } from '@/functions/desk'
import { getCatalog, getTest, searchTests } from '@/functions/catalog'
import type { SearchArgs } from '@/lib/search'

export const catalogQuery = queryOptions({
  queryKey: ['catalog'],
  queryFn: () => getCatalog(),
  staleTime: 60_000,
})

export const searchQuery = (args: SearchArgs) =>
  queryOptions({
    queryKey: ['search', args],
    queryFn: () => searchTests({ data: args }),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })

export const testQuery = (slug: string) =>
  queryOptions({
    queryKey: ['test', slug],
    queryFn: () => getTest({ data: slug }),
    staleTime: 60_000,
  })

export const pricingQuery = (filter: string) =>
  queryOptions({
    queryKey: ['pricing', filter],
    queryFn: () => listPricing({ data: filter }),
    staleTime: 0,
    placeholderData: keepPreviousData,
  })

/** Front desk visits; refreshed every minute so new website bookings show up on their own. */
export const deskQuery = (args: DeskArgs) =>
  queryOptions({
    queryKey: ['desk', args],
    queryFn: () => listBookings({ data: args }),
    staleTime: 0,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  })

/** Everything that shows prices to patients. */
export const PUBLIC_PRICE_KEYS = [['catalog'], ['search'], ['test']] as const

import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { fetchRentSample } from './fetch-listings'
import { TAG_LISTINGS } from '@/lib/cache/tags'
import { computeAvailability, summarizeRows, type RentStats } from './rent-math'

/**
 * Server layer over the pure maths in `rent-math.ts`. Kept separate so the
 * computation that produces our published statistics can be unit-tested
 * without a database (`server-only` cannot be imported by a test runner).
 *
 * Everything from rent-math is re-exported, so call sites keep importing from
 * '@/lib/seo/rent-stats' unchanged.
 */
export * from './rent-math'

// Cached like the sample it is computed from (and so its `asOf` date is the
// moment the numbers were computed, not the moment the page was viewed).
export async function computeRentStats(): Promise<RentStats> {
  'use cache'
  cacheLife('hours')
  cacheTag(TAG_LISTINGS)
  const rows = (await fetchRentSample()).filter(
    r => r.price_per_month != null && r.price_per_month > 0,
  )
  return { ...summarizeRows(rows), availability: computeAvailability(rows) }
}

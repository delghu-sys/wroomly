import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { createPublicClient } from '@/lib/supabase/public'
import { TAG_LISTINGS } from '@/lib/cache/tags'
import { PUBLIC_LISTING_COLUMNS } from '@/lib/listings/columns'
import type { ListingWithDetails } from '@/types/database'

// Runs under the anon client, so it must not `select('*')` — the anon role
// can't read the columns locked by migration 035.
//
// Every helper here is cached (the same result for every visitor) and tagged
// `listings`, so a listing change expires it at once via /api/revalidate.
// cacheLife('hours') is only the safety net if that call ever fails.
const LISTING_SELECT = `
  ${PUBLIC_LISTING_COLUMNS},
  listing_images(*),
  listing_amenities(*),
  swap_preferences(*),
  users:supplier_id(id, full_name, avatar_url, university, is_verified)
`

/**
 * Fetch active listings for an SEO landing page, filtered by either
 * neighborhood or residence_name (building). status='active' keeps test
 * / archived listings out of indexable pages automatically.
 */
export async function fetchActiveListings(
  filter: { neighborhood: string } | { residenceName: string },
  limit = 24,
): Promise<ListingWithDetails[]> {
  'use cache'
  cacheLife('hours')
  cacheTag(TAG_LISTINGS)
  const supabase = createPublicClient()
  let q = supabase
    .from('listings')
    .select(LISTING_SELECT)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(limit)

  if ('neighborhood' in filter) {
    q = q.eq('neighborhood', filter.neighborhood)
  } else {
    q = q.eq('residence_name', filter.residenceName)
  }

  const { data } = await q
  return (data ?? []) as unknown as ListingWithDetails[]
}

/**
 * The newest active listings across all of Ann Arbor, for the /umich-sublets
 * landing page (the other helper needs a neighborhood or building filter).
 */
export async function fetchLatestActiveListings(limit = 12): Promise<ListingWithDetails[]> {
  'use cache'
  cacheLife('hours')
  cacheTag(TAG_LISTINGS)
  const supabase = createPublicClient()
  const { data } = await supabase
    .from('listings')
    .select(LISTING_SELECT)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data ?? []) as unknown as ListingWithDetails[]
}

export interface RentSampleRow {
  price_per_month: number | null // cents
  bedrooms: number | null
  neighborhood: string | null
  furnished: boolean
  available_from: string | null
  available_to: string | null
}

/**
 * Minimal price sample of every active listing, for the live rent-prices
 * guide. Only aggregate stats are ever rendered from this — no listing
 * details — so the tiny select keeps it cheap.
 */
export async function fetchRentSample(): Promise<RentSampleRow[]> {
  'use cache'
  cacheLife('hours')
  cacheTag(TAG_LISTINGS)
  const supabase = createPublicClient()
  const { data } = await supabase
    .from('listings')
    .select('price_per_month, bedrooms, neighborhood, furnished, available_from, available_to')
    .eq('status', 'active')
    .not('price_per_month', 'is', null)
    .limit(1000)
  return (data ?? []) as RentSampleRow[]
}

/**
 * When the cached listing data above was last refreshed, as an ISO string,
 * for the "as of <date>" lines on the SEO pages. Cached and tagged exactly
 * like the data, so the date moves with it (reading the clock directly in a
 * cached page is not allowed, and would claim a freshness the data lacks).
 */
export async function listingDataAsOf(): Promise<string> {
  'use cache'
  cacheLife('hours')
  cacheTag(TAG_LISTINGS)
  return new Date().toISOString()
}

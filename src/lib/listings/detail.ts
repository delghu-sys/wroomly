import 'server-only'
import { cache } from 'react'
import { cacheLife, cacheTag } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { createPublicClient } from '@/lib/supabase/public'
import { PUBLIC_LISTING_COLUMNS } from '@/lib/listings/columns'
import { suspendedIds } from '@/lib/moderation/suspension'
import { listingTag, userTag } from '@/lib/cache/tags'
import { getViewer } from '@/lib/auth/viewer'
import type { ListingWithDetails } from '@/types/database'

export type ListingDetail = ListingWithDetails & {
  users: {
    id: string
    full_name: string | null
    avatar_url: string | null
    university: string | null
    created_at: string
    bio: string | null
    instagram_handle: string | null
    is_verified: boolean | null
  }
}

export interface ListingPageData {
  listing: ListingDetail
  supplierRatingAvg: number | null
  supplierReviewCount: number
  saveCount: number
  viewCount: number
}

const DETAIL_SELECT = `
  ${PUBLIC_LISTING_COLUMNS},
  listing_images(*),
  listing_amenities(*),
  swap_preferences(*),
  users:supplier_id(id, full_name, avatar_url, university, created_at, bio, instagram_handle, is_verified)
`

/** Statuses anyone may see. Others are only shown to the owner or the payer. */
export const PUBLIC_STATUSES = ['active', 'rented', 'swapped']

async function loadPageData(db: SupabaseClient, id: string): Promise<ListingPageData | null> {
  const { data } = await db.from('listings').select(DETAIL_SELECT).eq('id', id).maybeSingle()
  if (!data) return null
  const listing = data as unknown as ListingDetail
  listing.listing_images.sort((a, b) => a.display_order - b.display_order)

  // Activity cues (real save count from favorites, real view count from
  // listing_viewed events) need the service role: favorites RLS is per-user
  // and analytics_events is service-only. A failure just yields 0.
  const service = createServiceClient()
  const [{ data: reviews }, { count: saves }, { count: views }] = await Promise.all([
    db.from('reviews').select('rating').eq('reviewee_id', listing.supplier_id),
    service.from('favorites').select('id', { count: 'exact', head: true }).eq('listing_id', id),
    service
      .from('analytics_events')
      .select('id', { count: 'exact', head: true })
      .eq('name', 'listing_viewed')
      .eq('props->>listingId', id),
  ])
  const ratings = (reviews ?? []) as { rating: number }[]
  return {
    listing,
    supplierReviewCount: ratings.length,
    supplierRatingAvg: ratings.length ? ratings.reduce((a, r) => a + r.rating, 0) / ratings.length : null,
    saveCount: saves ?? 0,
    viewCount: views ?? 0,
  }
}

/**
 * The listing page as a signed-out visitor sees it, cached for everyone.
 * Null when the listing is not public (a draft, archived, or its host is
 * suspended); the page then falls back to a per-viewer read, so the owner and
 * the renter who paid can still open it.
 *
 * Expired at once by /api/revalidate when the listing, its photos or its host
 * change (tags `listing:<id>` and `user:<host id>`).
 */
export async function getPublicListing(id: string): Promise<ListingPageData | null> {
  'use cache'
  cacheLife('hours')
  cacheTag(listingTag(id))
  const page = await loadPageData(createPublicClient(), id)
  if (!page) return null
  cacheTag(userTag(page.listing.supplier_id))
  if (!PUBLIC_STATUSES.includes(page.listing.status)) return null
  // RLS already hides a suspended host's listings from visitors; this is the
  // belt to that pair of braces.
  if ((await suspendedIds([page.listing.supplier_id])).size > 0) return null
  return page
}

/** Uncached read under the viewer's own session, for non-public listings. */
export async function getListingForViewer(id: string): Promise<ListingPageData | null> {
  return loadPageData(await createClient(), id)
}

export interface ListingViewerState {
  authUser: { id: string } | null
  isOwner: boolean
  hasPaid: boolean
  existingInquiry: { id: string; status: string } | null
  conversationId: string | null
}

/**
 * What this viewer's relationship to the listing is: owner, renter who paid,
 * an existing inquiry and its chat. Per request, shared by every part of the
 * page that needs it (React `cache`).
 */
export const getListingViewerState = cache(
  async (listingId: string, supplierId: string): Promise<ListingViewerState> => {
    const { authUser } = await getViewer()
    if (!authUser) {
      return { authUser: null, isOwner: false, hasPaid: false, existingInquiry: null, conversationId: null }
    }
    const isOwner = authUser.id === supplierId
    if (isOwner) {
      return { authUser: { id: authUser.id }, isOwner, hasPaid: false, existingInquiry: null, conversationId: null }
    }

    const supabase = await createClient()
    const [inquiryRes, paidRes] = await Promise.all([
      supabase
        .from('inquiries')
        .select('id, status')
        .eq('listing_id', listingId)
        .eq('consumer_id', authUser.id)
        .maybeSingle(),
      supabase
        .from('transactions')
        .select('id')
        .eq('listing_id', listingId)
        .eq('payer_id', authUser.id)
        .eq('status', 'succeeded')
        .maybeSingle(),
    ])
    const existingInquiry = inquiryRes.data as { id: string; status: string } | null

    let conversationId: string | null = null
    if (existingInquiry) {
      const { data: convo } = await supabase
        .from('conversations')
        .select('id')
        .eq('inquiry_id', existingInquiry.id)
        .maybeSingle()
      conversationId = convo?.id ?? null
    }

    return {
      authUser: { id: authUser.id },
      isOwner,
      hasPaid: !!paidRes.data,
      existingInquiry,
      conversationId,
    }
  },
)

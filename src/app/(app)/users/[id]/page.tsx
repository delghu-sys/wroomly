import { notFound } from 'next/navigation'
import { suspendedIds } from '@/lib/moderation/suspension'
import type { Metadata } from 'next'
import { cacheLife, cacheTag } from 'next/cache'
import { createPublicClient } from '@/lib/supabase/public'
import { TAG_LISTINGS, userTag } from '@/lib/cache/tags'
import { PUBLIC_LISTING_COLUMNS } from '@/lib/listings/columns'
import type {
  User,
  UserPhoto,
  Review,
  ListingWithDetails,
} from '@/types/database'
import { Home, NotebookPen, Star } from 'lucide-react'
import { ProfileHero } from '@/components/users/ProfileHero'
import { SocialPill } from '@/components/users/SocialPill'
import { ProfileEmpty } from '@/components/users/ProfileEmpty'
import { UserListingsStrip } from '@/components/users/UserListingsStrip'
import { ReviewList } from '@/components/users/ReviewList'
import { ScrollReveal } from '@/components/home/ScrollReveal'

// User profile photos live in the same listing-images bucket under a
// `profile-photos/<user_id>/…` prefix, so the URL helper is shared with
// listings. See ProfileForm for the upload path convention.
import { getListingImageUrl as photoUrl } from '@/lib/utils/listing'
import { ReportDialog } from '@/components/report/ReportDialog'

/**
 * Everything on a public profile, cached for every visitor (nothing on this
 * page depends on who is looking). Null for an unknown or suspended account.
 * Expired at once by /api/revalidate when the profile, its photos, its
 * reviews or its listings change (tags `user:<id>` and `listings`).
 */
async function getPublicProfile(id: string) {
  'use cache'
  cacheLife('hours')
  cacheTag(userTag(id), TAG_LISTINGS)
  const supabase = createPublicClient()

  // Public profile: select only non-sensitive columns. The anon role is
  // column-restricted on `users` (migration 021), so `select('*')` would 403
  // for logged-out visitors. These are exactly the fields rendered below.
  const { data: user } = await supabase
    .from('users')
    .select(
      'id, full_name, avatar_url, university, bio, instagram_handle, user_type, is_verified, created_at'
    )
    .eq('id', id)
    .single()

  if (!user) return null
  if ((await suspendedIds([id])).size > 0) return null
  const u = user as User

  const [photosRes, reviewsRes, listingsRes] = await Promise.all([
    supabase
      .from('user_photos')
      .select('*')
      .eq('user_id', id)
      .order('display_order', { ascending: true }),
    supabase
      .from('reviews')
      .select(
        '*, reviewer:users!reviews_reviewer_id_fkey(id, full_name, avatar_url)'
      )
      .eq('reviewee_id', id)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('listings')
      .select(`
        ${PUBLIC_LISTING_COLUMNS},
        listing_images(*),
        listing_amenities(*),
        swap_preferences(*),
        users:supplier_id(id, full_name, avatar_url, university, is_verified)
      `)
      .eq('supplier_id', id)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(24),
  ])

  const photos = (photosRes.data ?? []) as UserPhoto[]
  const reviews = (reviewsRes.data ?? []) as (Review & {
    reviewer: Pick<User, 'id' | 'full_name' | 'avatar_url'>
  })[]
  const listings = (listingsRes.data ?? []) as unknown as ListingWithDetails[]

  return { user: u, photos, reviews, listings }
}

// Pre-build the profiles of the hosts behind the newest listings; any other
// profile is rendered on its first visit and cached from then on.
export async function generateStaticParams() {
  const { data } = await createPublicClient()
    .from('listings')
    .select('supplier_id')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(30)
  const ids = [...new Set((data ?? []).map(r => r.supplier_id as string))]
  return ids.length ? ids.map(id => ({ id })) : [{ id: '00000000-0000-0000-0000-000000000000' }]
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  // A suspended account's name must not leak through the tab title or
  // link previews either (the page body already 404s).
  const profile = await getPublicProfile(id)
  if (!profile) {
    return { title: 'Profile not found', robots: { index: false, follow: false } }
  }
  const data = profile.user

  const name = data?.full_name ?? 'Profile'
  const description = (data as { is_verified?: boolean } | null)?.is_verified
    ? 'Verified University of Michigan student on Wroomly.'
    : 'Member profile on Wroomly.'

  return {
    title: name,
    description,
    alternates: { canonical: `/users/${id}` },
    openGraph: {
      title: `${name} | Wroomly`,
      description,
      images: ['/og-default.png'],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${name} | Wroomly`,
      description,
      images: ['/og-default.png'],
    },
  }
}

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const profile = await getPublicProfile(id)
  if (!profile) notFound()
  const { user: u, photos, reviews, listings } = profile

  const ratingCount = reviews.length
  const ratingAvg =
    ratingCount > 0
      ? reviews.reduce((acc, r) => acc + r.rating, 0) / ratingCount
      : null

  const initials =
    u.full_name
      ?.split(' ')
      .map(n => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() ?? '?'

  return (
    <div className="relative min-h-[calc(100dvh-4rem)] bg-[oklch(0.985_0.006_85)] overflow-hidden">
      {/* Very subtle ambient mesh */}

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,360px)_1fr] gap-8 lg:gap-12">
          {/* ── Left column — profile info ── */}
          <div className="space-y-5">
            <ProfileHero
              fullName={u.full_name}
              avatarUrl={u.avatar_url}
              initials={initials}
              university={u.university}
              createdAt={u.created_at}
              isVerified={u.is_verified}
              isAdmin={u.user_type === 'admin'}
              userType={u.user_type}
              ratingAvg={ratingAvg}
              ratingCount={ratingCount}
            />

            <div className="px-1">
              <ReportDialog targetType="user" targetId={u.id} label="Report this profile" />
            </div>

            {/* Social */}
            {u.instagram_handle && (
              <ScrollReveal>
                <div className="px-1">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-ink-muted font-semibold mb-2.5">
                    Find them
                  </p>
                  <SocialPill network="instagram" handle={u.instagram_handle} />
                </div>
              </ScrollReveal>
            )}

            {/* About */}
            <ScrollReveal>
              <div className="px-1">
                <p className="text-[10px] uppercase tracking-[0.18em] text-ink-muted font-semibold mb-2.5">
                  About
                </p>
                {u.bio ? (
                  <p className="text-[14.5px] text-ink-soft leading-relaxed whitespace-pre-line max-w-prose">
                    {u.bio}
                  </p>
                ) : (
                  <ProfileEmpty
                    icon={<NotebookPen size={36} />}
                    title="No bio yet."
                    accent="Just vibes."
                    body="This student hasn't written a bio. You can still message them about a listing. Wroomly keeps replies and reputation public."
                  />
                )}
              </div>
            </ScrollReveal>
          </div>

          {/* ── Right column — listings + reviews ──
              min-w-0 lets this 1fr grid track shrink below the listings strip's
              content width so the strip scrolls horizontally instead of blowing
              the grid out and overlapping the profile column. */}
          <div className="space-y-12 min-w-0">
            {/* Listings */}
            <ScrollReveal>
              <section>
                <div className="flex items-baseline justify-between gap-3 mb-5">
                  <h2 className="font-display text-2xl sm:text-3xl tracking-tight text-ink leading-[1.05]">
                    Active{' '}
                    <span className="italic font-light text-gold-deep">
                      listings
                    </span>
                  </h2>
                  {listings.length > 0 && (
                    <span className="text-[12px] text-ink-muted tabular-nums shrink-0">
                      {listings.length} {listings.length === 1 ? 'place' : 'places'}
                    </span>
                  )}
                </div>

                {listings.length > 0 ? (
                  <UserListingsStrip listings={listings} />
                ) : (
                  <ProfileEmpty
                    icon={<Home size={36} />}
                    title="No active listings"
                    accent="right now."
                    body={
                      u.user_type === 'supplier'
                        ? 'This supplier hasn’t posted a place yet, or their listings are paused. Check back next semester.'
                        : 'This student is browsing, not listing. Their reviews and reputation appear below.'
                    }
                  />
                )}
              </section>
            </ScrollReveal>

            {/* Photos — keep if present, in a tight grid */}
            {photos.length > 0 && (
              <ScrollReveal>
                <section>
                  <h2 className="font-display text-2xl sm:text-3xl tracking-tight text-ink leading-[1.05] mb-5">
                    Photos
                  </h2>
                  <div className="grid grid-cols-3 gap-3">
                    {photos.slice(0, 6).map(photo => (
                      <div
                        key={photo.id}
                        className="aspect-square rounded-2xl overflow-hidden bg-[oklch(0.95_0.01_85)] border border-line"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photoUrl(photo.storage_path)}
                          alt=""
                          loading="lazy"
                          className="w-full h-full object-cover hover:scale-105 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        />
                      </div>
                    ))}
                  </div>
                </section>
              </ScrollReveal>
            )}

            {/* Reviews */}
            <ScrollReveal>
              <section>
                <div className="flex items-baseline justify-between gap-3 mb-5">
                  <h2 className="font-display text-2xl sm:text-3xl tracking-tight text-ink leading-[1.05]">
                    Reviews
                  </h2>
                  {ratingCount > 0 && (
                    <span className="text-[12px] text-ink-muted tabular-nums shrink-0">
                      {ratingCount}{' '}
                      {ratingCount === 1 ? 'review' : 'reviews'}
                    </span>
                  )}
                </div>

                {reviews.length > 0 ? (
                  <ReviewList reviews={reviews} />
                ) : (
                  <ProfileEmpty
                    icon={<Star size={36} />}
                    title="Reviews appear here"
                    accent="after a stay."
                    body="Once a booking wraps up, both sides leave a public review. Reputation makes the next match easier for everyone."
                  />
                )}
              </section>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </div>
  )
}

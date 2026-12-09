import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { suspendedIds } from '@/lib/moderation/suspension'
import { listingTitle, listingDescription, isIndexableListing } from '@/lib/seo/listing-meta'
import type { Metadata } from 'next'
import { createPublicClient } from '@/lib/supabase/public'
import {
  getPublicListing,
  getListingForViewer,
  getListingViewerState,
  PUBLIC_STATUSES,
  type ListingDetail,
  type ListingPageData,
} from '@/lib/listings/detail'
import { BrandedGallery } from '@/components/listings/BrandedGallery'
import { ListingMap } from '@/components/listings/ListingMap'
import { AmenityGrid } from '@/components/listings/AmenityGrid'
import { SupplierCard } from '@/components/listings/SupplierCard'
import { BookingSidebar } from '@/components/listings/BookingSidebar'
import { EmailAlertCapture } from '@/components/listings/EmailAlertCapture'
import { AccountPrompt } from '@/components/listings/AccountPrompt'
import { BrandChip } from '@/components/brand/BrandChip'
import { ScrollReveal } from '@/components/home/ScrollReveal'
import { ShareListing } from '@/components/listings/ShareListing'
import { ViewPing } from '@/components/listings/ViewPing'
import {
  BedDouble,
  Bath,
  Maximize2,
  Calendar,
  MapPin,
  Eye,
  Heart,
  Footprints,
} from 'lucide-react'
import { walkToCampus } from '@/lib/campus'
import { formatDateRange, getListingImageUrl } from '@/lib/utils/listing'
import {
  JsonLd,
  listingJsonLd,
  breadcrumbJsonLd,
} from '@/components/seo/JsonLd'
import { ReportDialog } from '@/components/report/ReportDialog'

/*
 * A public listing page is the same for every visitor, so it is served from
 * the cache (getPublicListing). Only three small parts depend on who is
 * looking, and each is filled in per request inside <Suspense>: the booking
 * box, the report link and the "your reservation" banner.
 *
 * A listing that is not public (a draft, archived after booking, or a
 * suspended host's) is not in that cache; it is read under the viewer's own
 * session instead, so its owner and the renter who paid still see it and
 * everyone else gets a 404, exactly as before.
 */

// Pre-build the newest listings; any other id is rendered on its first visit
// and cached from then on.
export async function generateStaticParams() {
  const { data } = await createPublicClient()
    .from('listings')
    .select('id')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(30)
  const ids = (data ?? []).map(r => ({ id: r.id as string }))
  // At least one entry is required for the route to prerender at all.
  return ids.length ? ids : [{ id: '00000000-0000-0000-0000-000000000000' }]
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const page = await getPublicListing(id)

  // Not public: either gone, or only visible to its owner / the renter who
  // paid. Neither belongs in search.
  if (!page) {
    return { title: 'Listing', robots: { index: false, follow: false } }
  }
  const data = page.listing

  const title = listingTitle(data)
  const description = listingDescription(data)
  // Partner-imported listings stay browsable but out of the index.
  const indexable = isIndexableListing(data.source)

  return {
    // `absolute`: the title already fits a results page without the brand.
    title: { absolute: title },
    description,
    alternates: {
      canonical: `/listings/${id}`,
    },
    ...(indexable ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title: `${title} | Wroomly`,
      description,
      type: 'website',
      images: ['/og-default.png'],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} | Wroomly`,
      description,
      images: ['/og-default.png'],
    },
  }
}

export default async function ListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const page = await getPublicListing(id)
  if (page) return <ListingView page={page} isPubliclyVisible />

  return (
    <Suspense fallback={<div className="min-h-[70vh]" />}>
      <RestrictedListing id={id} />
    </Suspense>
  )
}

/** A listing that is not public: only its owner and the renter who paid may see it. */
async function RestrictedListing({ id }: { id: string }) {
  const page = await getListingForViewer(id)
  if (!page) notFound()
  const l = page.listing
  const viewer = await getListingViewerState(l.id, l.supplier_id)
  const isPubliclyVisible = PUBLIC_STATUSES.includes(l.status)
  if (!isPubliclyVisible && !viewer.isOwner && !viewer.hasPaid) notFound()
  // A suspended host's listings disappear for everyone else at once.
  if (!viewer.isOwner && (await suspendedIds([l.supplier_id])).size > 0) notFound()
  return <ListingView page={page} isPubliclyVisible={isPubliclyVisible} />
}

/** Booking box for this viewer (owner, signed out, has an inquiry, has paid…). */
async function ListingSidebar({ listing }: { listing: ListingDetail }) {
  const v = await getListingViewerState(listing.id, listing.supplier_id)
  return (
    <BookingSidebar
      listing={listing}
      authUser={v.authUser}
      isOwner={v.isOwner}
      existingInquiry={v.existingInquiry}
      conversationId={v.conversationId}
      hasPaid={v.hasPaid}
    />
  )
}

async function ListingReport({ listingId, supplierId }: { listingId: string; supplierId: string }) {
  const v = await getListingViewerState(listingId, supplierId)
  if (!v.authUser || v.isOwner) return null
  return (
    <div className="mt-2">
      <ReportDialog targetType="listing" targetId={listingId} label="Report this listing" />
    </div>
  )
}

/*
 * "Your reservation" banner, shown when the viewer has paid for this listing.
 * Makes it obvious they are looking at their own booking (which is why the
 * page works even though the listing's status is no longer public).
 */
async function ReservationBanner({ listingId, supplierId }: { listingId: string; supplierId: string }) {
  const v = await getListingViewerState(listingId, supplierId)
  if (!v.hasPaid) return null
  return (
    <div
      className="mb-6 rounded-2xl border px-5 py-4 flex items-center gap-3"
      style={{
        background: 'oklch(0.96 0.04 142)',
        borderColor: 'oklch(0.85 0.10 142)',
        color: 'oklch(0.35 0.13 142)',
      }}
    >
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
        style={{ background: 'oklch(0.55 0.15 142)' }}
      >
        <svg
          className="w-4 h-4 text-white"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <div className="flex-1">
        <p className="font-display text-base tracking-tight">
          Your reservation
        </p>
        <p className="text-xs opacity-80 mt-0.5">
          You booked this place. It&apos;s hidden from the public browse
          but stays here for you in <strong>My applications</strong>.
        </p>
      </div>
    </div>
  )
}

function ListingView({ page, isPubliclyVisible }: { page: ListingPageData; isPubliclyVisible: boolean }) {
  const { listing: l, saveCount, viewCount, supplierRatingAvg, supplierReviewCount } = page
  const sortedImages = l.listing_images
  const walk = walkToCampus(l.lat, l.lng)
  const amenities = l.listing_amenities.map(a => a.amenity)

  // SEO: only emit Accommodation/Breadcrumb structured data for publicly
  // visible listings. An archived/rented listing that's only reachable
  // because the viewer booked it shouldn't surface as available inventory.
  return (
    <div className="bg-background">
      {isPubliclyVisible && (
        <JsonLd
          data={[
            listingJsonLd({
              id: l.id,
              title: l.title,
              description: l.description,
              pricePerMonthCents: l.price_per_month,
              bedrooms: l.bedrooms,
              bathrooms: l.bathrooms,
              neighborhood: l.neighborhood,
              city: l.city,
              state: l.state,
              availableFrom: l.available_from,
              availableTo: l.available_to,
              furnished: l.furnished,
              petsAllowed: l.pets_allowed,
              imageUrls: sortedImages.map(img => getListingImageUrl(img.storage_path)),
            }),
            breadcrumbJsonLd([
              { name: 'Home', path: '/' },
              { name: 'Browse', path: '/listings' },
              { name: l.title, path: `/listings/${l.id}` },
            ]),
          ]}
        />
      )}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        {/* "Your reservation" banner — shown when the viewer has paid for
            this listing. Makes it immediately obvious they're looking at
            their own booking (which is why the page works even though the
            listing's status is no longer public). */}
        <Suspense fallback={null}>
          <ReservationBanner listingId={l.id} supplierId={l.supplier_id} />
        </Suspense>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-10">
          {/* Left: main content */}
          <div className="lg:col-span-2 space-y-10">
            {/* Hero gallery — CSS entrance, NOT ScrollReveal: this is the
                page's LCP element, and a motion-gated entrance renders it
                invisible until the bundle hydrates (~7s on a slow phone). */}
            <div className="animate-fade-up">
              <BrandedGallery images={sortedImages} title={l.title} />
            </div>

            {/* Title + badges — same: above the fold, must not wait for JS. */}
            <div className="animate-fade-up" style={{ animationDelay: '0.1s' }}>
              <div>
                <ViewPing listingId={l.id} />
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <BrandChip variant="navy">Sublet</BrandChip>
                    {l.furnished && <BrandChip variant="ghost">Furnished</BrandChip>}
                    {l.utilities_included && (
                      <BrandChip variant="ghost">Utilities included</BrandChip>
                    )}
                    {l.pets_allowed && <BrandChip variant="ghost">Pets OK</BrandChip>}
                  </div>
                  <ShareListing
                    listingId={l.id}
                    title={l.title}
                    priceLabel={
                      l.price_per_month
                        ? `$${Math.round(l.price_per_month / 100).toLocaleString()}/mo`
                        : null
                    }
                  />
                  <Suspense fallback={null}>
                    <ListingReport listingId={l.id} supplierId={l.supplier_id} />
                  </Suspense>
                </div>

                <h1 className="font-display text-[clamp(2rem,4vw,3.25rem)] tracking-tight text-ink leading-[1.05]">
                  {l.title}
                </h1>
                {l.neighborhood && (
                  <p className="mt-3 text-ink-muted flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-gold-deep" strokeWidth={1.75} />
                    {l.neighborhood}, {l.city}, {l.state}
                  </p>
                )}
                {/* Honest activity cues — real counts only, hidden until they
                    reach 3 so a fresh listing never shows a sad zero and the
                    numbers are never fabricated (audit item 3). */}
                {(viewCount >= 3 || saveCount >= 3) && (
                  <p className="mt-2 flex items-center gap-4 text-[13px] text-ink-muted">
                    {viewCount >= 3 && (
                      <span className="inline-flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
                        {viewCount.toLocaleString()} student{viewCount === 1 ? '' : 's'} viewed
                      </span>
                    )}
                    {saveCount >= 3 && (
                      <span className="inline-flex items-center gap-1.5">
                        <Heart className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Saved by {saveCount.toLocaleString()}
                      </span>
                    )}
                  </p>
                )}
                {/* Source provenance (seed or partner) — honest attribution + link. */}
                {l.source !== 'user' && l.source_name && (
                  <p className="mt-2 text-[13px] text-ink-muted">
                    Listed on{' '}
                    {l.source_url ? (
                      <a
                        href={l.source_url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="text-navy underline underline-offset-2 hover:text-ink"
                      >
                        {l.source_name}
                      </a>
                    ) : (
                      <span className="text-ink-soft">{l.source_name}</span>
                    )}
                  </p>
                )}
              </div>
            </div>

            {/* Key details — 4 stat tiles */}
            <ScrollReveal delay={0.15}>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  {
                    icon: BedDouble,
                    label: 'Bedrooms',
                    value:
                      l.bedrooms === 0
                        ? 'Studio'
                        : l.bedrooms
                          ? `${l.bedrooms} bed`
                          : '—',
                  },
                  {
                    icon: Bath,
                    label: 'Bathrooms',
                    value: l.bathrooms ? `${l.bathrooms} bath` : '—',
                  },
                  {
                    icon: Maximize2,
                    label: 'Size',
                    // TODO(data): The `sq_ft` field is rendering values that
                    // look off for some listings (e.g. a Verve studio reports
                    // ~121 sq ft when Ann Arbor studios are typically
                    // 400–600 sq ft). Either the supplier entered the wrong
                    // figure or the unit drifted somewhere upstream. Audit
                    // the schema + wizard input before changing display.
                    value: l.sq_ft ? `${l.sq_ft} sq ft` : '—',
                  },
                  {
                    icon: Calendar,
                    label: 'Available',
                    value: formatDateRange(l.available_from, l.available_to),
                  },
                ].map(({ icon: Icon, label, value }) => (
                  <div
                    key={label}
                    className="rounded-2xl p-4 border border-line bg-surface"
                  >
                    <div className="w-9 h-9 rounded-xl bg-maize-bright/12 text-gold-deep flex items-center justify-center mb-3">
                      <Icon className="w-4 h-4" strokeWidth={1.75} />
                    </div>
                    <p className="text-[10px] uppercase tracking-[0.15em] text-ink-muted font-semibold">
                      {label}
                    </p>
                    <p className="font-display text-base text-ink mt-0.5 tracking-tight">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
            </ScrollReveal>

            {/* Description */}
            {l.description && (
              <ScrollReveal>
                <div>
                  <h2 className="font-display text-[1.75rem] tracking-tight text-ink mb-4 leading-tight">
                    About this place
                  </h2>
                  <p className="text-ink-soft leading-relaxed whitespace-pre-line max-w-[65ch]">
                    {l.description}
                  </p>
                </div>
              </ScrollReveal>
            )}

            {/* Amenities */}
            {amenities.length > 0 && (
              <ScrollReveal>
                <div>
                  <h2 className="font-display text-[1.75rem] tracking-tight text-ink mb-5 leading-tight">
                    Amenities
                  </h2>
                  <AmenityGrid amenities={amenities} />
                </div>
              </ScrollReveal>
            )}

            {/* Map */}
            {l.lat && l.lng && (
              <ScrollReveal>
                <div>
                  <h2 className="font-display text-[1.75rem] tracking-tight text-ink mb-4 leading-tight">
                    Location
                  </h2>
                  {walk && (
                    <p className="flex items-center gap-1.5 text-[15px] font-medium text-navy mb-3">
                      <Footprints className="w-4 h-4 shrink-0" />
                      {walk.label}
                      <span className="font-normal text-ink-muted">
                        · estimated from the approximate address
                      </span>
                    </p>
                  )}
                  <ListingMap lat={l.lat} lng={l.lng} neighborhood={l.neighborhood} />
                </div>
              </ScrollReveal>
            )}

            {/* Visitors who came from an alert email get a soft, dismissible
                sign-up prompt. Client-only and inert for everyone else. */}
            <AccountPrompt listingId={l.id} />

            {/* Most visitors never sign up. An email address is a much smaller
                ask, and a way to bring them back when a match appears. */}
            <EmailAlertCapture
              context={{
                kind: 'listing',
                neighborhood: l.neighborhood,
                pricePerMonthCents: l.price_per_month,
                bedrooms: l.bedrooms,
              }}
              heading="Want more places like this?"
              blurb={`We'll email you new sublets ${l.neighborhood ? `in ${l.neighborhood}` : 'near campus'}${l.price_per_month ? ' around this price' : ''}, so you don't have to keep checking.`}
            />

            {/* Supplier card */}
            <ScrollReveal>
              <div>
                <h2 className="font-display text-[1.75rem] tracking-tight text-ink mb-4 leading-tight">
                  Listed by
                </h2>
                <SupplierCard
                  user={l.users}
                  ratingAvg={supplierRatingAvg}
                  reviewCount={supplierReviewCount}
                />
              </div>
            </ScrollReveal>
          </div>

          {/* Right: booking sidebar */}
          <div className="lg:col-span-1">
            <Suspense
              fallback={
                <BookingSidebar
                  listing={l}
                  authUser={null}
                  isOwner={false}
                  existingInquiry={null}
                  conversationId={null}
                  hasPaid={false}
                  pending
                />
              }
            >
              <ListingSidebar listing={l} />
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  )
}

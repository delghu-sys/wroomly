import { notFound } from 'next/navigation'
import { clampTitle } from '@/lib/seo/meta'
import type { Metadata } from 'next'
import Link from 'next/link'
import { NEIGHBORHOOD_CONTENT, getNeighborhood, neighborhoodDescription, neighborhoodTitle } from '@/lib/seo/neighborhoods'
import { BUILDINGS } from '@/lib/seo/buildings'
import { fetchActiveListings, fetchRentSample, listingDataAsOf } from '@/lib/seo/fetch-listings'
import { neighborhoodRent, usd } from '@/lib/seo/rent-stats'
import { BrandListingCard } from '@/components/listings/BrandListingCard'
import { Breadcrumbs } from '@/components/seo/Breadcrumbs'
import { JsonLd, breadcrumbJsonLd, faqJsonLd } from '@/components/seo/JsonLd'
import { MapPin, ArrowRight, Check } from 'lucide-react'

// Pre-render all neighborhood pages at build time.
export function generateStaticParams() {
  return NEIGHBORHOOD_CONTENT.map(n => ({ neighborhood: n.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ neighborhood: string }>
}): Promise<Metadata> {
  const { neighborhood } = await params
  const n = getNeighborhood(neighborhood)
  if (!n) return { title: 'Neighborhood not found' }

  const title = clampTitle(neighborhoodTitle(n))
  const description = neighborhoodDescription(n)
  return {
    title,
    description,
    alternates: { canonical: `/ann-arbor/${n.slug}` },
    openGraph: { title: `${title} | Wroomly`, description, images: ['/og-default.png'] },
  }
}

export default async function NeighborhoodPage({
  params,
}: {
  params: Promise<{ neighborhood: string }>
}) {
  const { neighborhood } = await params
  const n = getNeighborhood(neighborhood)
  if (!n) notFound()

  const listings = await fetchActiveListings({ neighborhood: n.name })

  // Live rent for THIS neighborhood. Computed from the full active set rather
  // than `listings` above, which is capped at 24 — a median over a truncated
  // sample would be wrong for the busiest neighborhoods (Kerrytown has ~48).
  const rentSample = await fetchRentSample()
  const rent = neighborhoodRent(rentSample, n.name)
  const asOf = new Date(await listingDataAsOf()).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Ann Arbor neighborhoods', path: '/listings' },
          { name: n.name, path: `/ann-arbor/${n.slug}` },
        ])}
      />
      {/* FAQPage markup only when the visible FAQ section below is rendered. */}
      {n.faqs && n.faqs.length > 0 && <JsonLd data={faqJsonLd(n.faqs)} />}

      <Breadcrumbs
        crumbs={[
          { name: 'Home', path: '/' },
          { name: 'Browse', path: '/listings' },
          { name: n.name },
        ]}
      />

      {/* Hero */}
      <header className="max-w-3xl">
        <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.22em] text-gold-deep font-bold mb-3">
          <MapPin className="w-3.5 h-3.5" /> Ann Arbor · Neighborhood
        </p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-tight text-ink leading-[1.05] text-balance">
          {n.h1 ? n.h1.plain : <>{n.name} sublets near the </>}
          <span className="italic font-light text-navy">
            {n.h1 ? n.h1.italic : 'University of Michigan.'}
          </span>
        </h1>
        <p className="mt-4 text-lg text-ink-muted leading-relaxed">{n.tagline}</p>

        {/* Live rent figure. Deliberately a self-contained sentence with the
            number, the sample size and the date in it: that is the form an
            answer engine can lift and attribute without needing the rest of
            the page. Hidden entirely when the sample is too thin to report. */}
        {rent.medianCents != null && (
          <p className="mt-5 text-[15px] text-ink-soft leading-relaxed border-l-2 border-gold-deep/40 pl-4">
            The median asking rent for a {n.name} sublet is{' '}
            <strong className="text-ink font-semibold">
              {usd(rent.medianCents)} per month
            </strong>
            , across {rent.count} active {n.name} listing
            {rent.count === 1 ? '' : 's'} on Wroomly as of {asOf}.{' '}
            <Link
              href="/guides/ann-arbor-rent-prices"
              className="text-navy underline underline-offset-2 hover:text-gold-deep transition-colors"
            >
              Compare every Ann Arbor neighborhood
            </Link>
            .
          </p>
        )}
      </header>

      {/* Area description */}
      <div className="mt-8 grid lg:grid-cols-[1.4fr_1fr] gap-8 items-start">
        <div className="space-y-4">
          {n.intro.map((p, i) => (
            <p key={i} className="text-[15px] text-ink-soft leading-relaxed">
              {p}
            </p>
          ))}
        </div>
        <aside className="rounded-3xl border border-line bg-surface p-6">
          <p className="text-[11px] uppercase tracking-[0.16em] text-ink-muted font-semibold mb-3">
            Quick take
          </p>
          <ul className="space-y-2.5">
            {n.highlights.map((h, i) => (
              <li key={i} className="flex items-start gap-2 text-[14px] text-ink-soft">
                <Check className="w-4 h-4 text-gold-deep shrink-0 mt-0.5" strokeWidth={2.5} />
                {h}
              </li>
            ))}
          </ul>
          <p className="mt-4 pt-4 border-t border-line text-[13px] text-ink-muted leading-relaxed">
            Best for {n.bestFor}.
          </p>
        </aside>
      </div>

      {/* Live listings */}
      <section className="mt-12">
        <div className="flex items-end justify-between mb-6">
          <h2 className="font-display text-2xl tracking-tight text-ink">
            {listings.length > 0
              ? `Live sublets in ${n.name}`
              : `No live sublets in ${n.name} right now`}
          </h2>
          <Link
            href="/listings"
            className="text-sm text-navy hover:text-ink flex items-center gap-1 shrink-0"
          >
            All Ann Arbor listings <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {listings.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {listings.map(l => (
              <BrandListingCard key={l.id} listing={l} />
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-line bg-surface/60 p-10 text-center">
            <p className="text-ink-soft">
              Nothing in {n.name} at the moment, but listings post all the time.
            </p>
            <Link
              href="/listings"
              className="inline-flex items-center gap-1.5 mt-4 h-11 px-5 rounded-full bg-navy-deep text-maize-bright text-sm font-semibold hover:bg-navy-deep/90 transition"
            >
              Browse all neighborhoods <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </section>


      {/* Optional extra content (sections, FAQ, links, sources). Only rendered
          for neighborhoods whose data entry provides it. */}
      {n.sections && n.sections.length > 0 && (
        <div className="mt-14 pt-8 border-t border-line max-w-3xl space-y-10">
          {n.sections.map(sec => (
            <section key={sec.heading}>
              <h2 className="font-display text-2xl tracking-tight text-ink">{sec.heading}</h2>
              <div className="mt-3 space-y-3">
                {sec.paragraphs.map((p, i) => (
                  <p key={i} className="text-[15px] text-ink-soft leading-relaxed">{p}</p>
                ))}
              </div>
              {sec.bullets && (
                <ul className="mt-3 space-y-2">
                  {sec.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2 text-[15px] text-ink-soft leading-relaxed">
                      <Check className="w-4 h-4 text-gold-deep shrink-0 mt-1" strokeWidth={2.5} />
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}

      {n.faqs && n.faqs.length > 0 && (
        <section className="mt-14 pt-8 border-t border-line max-w-3xl">
          <h2 className="font-display text-2xl tracking-tight text-ink mb-4">
            Questions about {n.name} housing
          </h2>
          <div className="divide-y divide-line border-y border-line">
            {n.faqs.map(f => (
              <div key={f.question} className="py-5">
                <h3 className="font-display text-lg text-ink tracking-tight leading-snug">{f.question}</h3>
                <p className="mt-2 text-[15px] text-ink-soft leading-relaxed">{f.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {((n.links && n.links.length > 0) || (n.sources && n.sources.length > 0)) && (
        <section className="mt-14 pt-8 border-t border-line">
          {n.links && n.links.length > 0 && (
            <>
              <p className="text-[11px] uppercase tracking-[0.16em] text-ink-muted font-semibold mb-4">
                Keep planning
              </p>
              <div className="flex flex-wrap gap-2">
                {n.links.map(l => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className="inline-flex items-center px-3.5 h-9 rounded-full text-[13px] font-medium bg-white/85 border border-line text-ink-soft hover:border-maize-bright/45 hover:text-ink transition"
                  >
                    {l.label}
                  </Link>
                ))}
              </div>
            </>
          )}
          {n.sources && n.sources.length > 0 && (
            <p className="mt-6 text-[13px] text-ink-muted leading-relaxed">
              Sources{n.sourcesReadOn ? `, read ${n.sourcesReadOn}` : ''}:{' '}
              {n.sources.map((l, i) => (
                <span key={l.href}>
                  {i > 0 && ', '}
                  <a href={l.href} rel="noopener" className="underline underline-offset-2 hover:text-ink">
                    {l.label}
                  </a>
                </span>
              ))}
              . Routes and hours change by term, so check the route page before you plan around a schedule.
            </p>
          )}
        </section>
      )}

      {/* Buildings located in this neighborhood — cross-links the two
          landing-page families so link equity flows both ways. */}
      {BUILDINGS.some(b => b.neighborhoodSlug === n.slug) && (
        <section className="mt-14 pt-8 border-t border-line">
          <p className="text-[11px] uppercase tracking-[0.16em] text-ink-muted font-semibold mb-4">
            Student buildings in {n.name}
          </p>
          <div className="flex flex-wrap gap-2">
            {BUILDINGS.filter(b => b.neighborhoodSlug === n.slug).map(b => (
              <Link
                key={b.slug}
                href={`/buildings/${b.slug}`}
                className="inline-flex items-center px-3.5 h-9 rounded-full text-[13px] font-medium bg-white/85 border border-line text-ink-soft hover:border-maize-bright/45 hover:text-ink transition"
              >
                {b.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Internal links to other neighborhoods */}
      <section className="mt-14 pt-8 border-t border-line">
        <p className="text-[11px] uppercase tracking-[0.16em] text-ink-muted font-semibold mb-4">
          Other Ann Arbor neighborhoods
        </p>
        <div className="flex flex-wrap gap-2">
          {NEIGHBORHOOD_CONTENT.filter(o => o.slug !== n.slug).map(o => (
            <Link
              key={o.slug}
              href={`/ann-arbor/${o.slug}`}
              className="inline-flex items-center px-3.5 h-9 rounded-full text-[13px] font-medium bg-white/85 border border-line text-ink-soft hover:border-maize-bright/45 hover:text-ink transition"
            >
              {o.name}
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}

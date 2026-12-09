import type { MatchProfile } from '../../types/database.ts'

/**
 * The one-field "email me new sublets like this" capture.
 *
 * A visitor types an email and nothing else, so the alert profile has to be
 * built FOR them from what they were just looking at: the listing they viewed
 * ("like this") or the filters on the search page. It goes through the same
 * Wroomly Match alert pipeline as the full concierge chat, so matching,
 * digests, unsubscribe and the manage page are all reused.
 *
 * Pure and dependency-free (no I/O, no path aliases), so every rule is
 * unit-tested with `node --test`; the route runs the result through
 * normalizeProfile as the real guard. The context comes from the
 * browser, so everything here is parsed defensively and anything unusable is
 * dropped to "no preference" rather than rejected.
 */

export type QuickAlertSource = 'listing_page' | 'search_page'

export type QuickAlertContext =
  | {
      kind: 'listing'
      neighborhood?: string | null
      /** Asking rent in cents, as stored on the listing. */
      pricePerMonthCents?: number | null
      bedrooms?: number | null
    }
  | {
      kind: 'search'
      /** The /listings URL params (same keys the browse page reads). */
      filters?: Record<string, string | undefined>
    }

export function quickAlertSource(ctx: QuickAlertContext): QuickAlertSource {
  return ctx.kind === 'listing' ? 'listing_page' : 'search_page'
}

/** "Under" a viewed listing's rent: 15% headroom, rounded up to a clean $50,
 *  so "like this" still catches the cheaper-and-slightly-dearer neighbours. */
export function budgetCeilingFor(priceCents: number): number {
  const dollars = (priceCents / 100) * 1.15
  return Math.ceil(dollars / 50) * 50
}

const usd = (n: number) => `$${n.toLocaleString('en-US')}`

function posInt(v: unknown): number | null {
  const n = typeof v === 'string' ? Number.parseInt(v, 10) : typeof v === 'number' ? v : NaN
  return Number.isInteger(n) && n > 0 && n <= 100000 ? n : null
}

function isoDate(v: unknown): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}(-\d{2})?$/.test(v)) return null
  const d = new Date(v.length === 7 ? `${v}-01` : v)
  return Number.isNaN(d.getTime()) ? null : v.length === 7 ? `${v}-01` : v
}

export function quickAlertProfile(
  ctx: QuickAlertContext,
  /** Neighborhood names we recognise; anything else is dropped. Omit to keep all. */
  knownNeighborhoods?: ReadonlySet<string>,
): MatchProfile {
  let neighborhoods: string[] = []
  let budgetMin: number | null = null
  let budgetMax: number | null = null
  let bedroomsMin: number | null = null
  let furnished: boolean | null = null
  let petsRequired: boolean | null = null
  let moveIn: string | null = null

  if (ctx.kind === 'listing') {
    if (ctx.neighborhood) neighborhoods = [ctx.neighborhood]
    if (typeof ctx.pricePerMonthCents === 'number' && ctx.pricePerMonthCents > 0) {
      budgetMax = budgetCeilingFor(ctx.pricePerMonthCents)
    }
    // A studio is 0 beds, which is a real, specific preference.
    if (typeof ctx.bedrooms === 'number' && Number.isInteger(ctx.bedrooms) && ctx.bedrooms >= 0 && ctx.bedrooms <= 10) {
      bedroomsMin = ctx.bedrooms
    }
  } else {
    const f = ctx.filters ?? {}
    if (f.neighborhood) neighborhoods = f.neighborhood.split(',').map(s => s.trim()).filter(Boolean)
    budgetMin = posInt(f.min_price)
    budgetMax = posInt(f.max_price)
    if (budgetMin != null && budgetMax != null && budgetMin > budgetMax) [budgetMin, budgetMax] = [null, budgetMax]
    if (f.bedrooms) {
      const beds = f.bedrooms.split(',').map(n => Number.parseInt(n, 10)).filter(n => Number.isInteger(n) && n >= 0 && n <= 10)
      if (beds.length) bedroomsMin = Math.min(...beds)
    }
    if (f.furnished === 'true') furnished = true
    if (f.pets === 'true') petsRequired = true
    moveIn = isoDate(f.available_from)
  }

  if (knownNeighborhoods) neighborhoods = neighborhoods.filter(n => knownNeighborhoods.has(n))

  const profile: MatchProfile = {
    version: 2,
    budget: { min: budgetMin, max: budgetMax, stretch_max: null, stretch_reason: null },
    timing: { move_in: moveIn, move_out: null, lease_type: null, duration_months: null, flexibility: 'flexible' },
    space: { whole_unit: null, bedrooms_min: bedroomsMin, bathrooms_min: null, roommates_ok: null, gender_pref: null },
    location: { anchors: [], neighborhoods },
    lifestyle: { tags: [], notes: null },
    amenities: { required: [], preferred: [] },
    furnished,
    pets_required: petsRequired,
    priorities: [],
    dealbreakers: [],
    weights: {},
    summary: null,
  }

  // The summary leads the welcome email, so say what was actually set.
  const bits: string[] = []
  if (profile.location.neighborhoods.length) bits.push(`in ${profile.location.neighborhoods.join(' or ')}`)
  if (profile.budget.max != null) bits.push(`under ${usd(profile.budget.max)}/mo`)
  if (profile.space.bedrooms_min != null) {
    bits.push(profile.space.bedrooms_min === 0 ? 'studios and up' : `${profile.space.bedrooms_min}+ bedrooms`)
  }
  return { ...profile, summary: bits.length ? `New sublets ${bits.join(', ')}.` : 'Every new sublet near campus.' }
}

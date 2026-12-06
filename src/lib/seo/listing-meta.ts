import { clampMeta } from './meta.ts'

/**
 * Search-result text for a single listing page, as pure functions.
 *
 * Titles are built to fit a results page WITHOUT the " | Wroomly" suffix
 * (the listing page opts out of the suffix): the old format plus suffix ran
 * 64 characters on average, so Google cut it off. The most specific version
 * that fits in 60 characters wins, naming the building when there is one,
 * and adding the dates when there is room, so two listings of the same size
 * and price in the same building no longer share a title.
 */

export interface ListingMetaInput {
  bedrooms: number | null
  neighborhood: string | null
  residence_name: string | null
  price_per_month: number | null // cents
  available_from: string | null // YYYY-MM-DD
  available_to: string | null
}

const MAX_TITLE = 60
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function bedroomLabel(bedrooms: number | null): string {
  if (bedrooms === 0) return 'Studio'
  if (bedrooms === 1) return '1-bedroom'
  return bedrooms ? `${bedrooms}-bedroom` : 'Room'
}

function priceLabel(cents: number | null): string {
  return cents ? `$${Math.round(cents / 100).toLocaleString('en-US')}/mo` : ''
}

/** "Jan–Aug 2027", or "Dec 2026–Aug 2027" across a year boundary. '' if either date is missing or unreadable. */
export function termLabel(from: string | null, to: string | null): string {
  const f = /^(\d{4})-(\d{2})-\d{2}/.exec(from ?? '')
  const t = /^(\d{4})-(\d{2})-\d{2}/.exec(to ?? '')
  if (!f || !t) return ''
  const [fy, fm, ty, tm] = [Number(f[1]), Number(f[2]) - 1, Number(t[1]), Number(t[2]) - 1]
  if (!MONTHS[fm] || !MONTHS[tm]) return ''
  // An end before the start is a typo in the listing, not a term to publish.
  if (fy > ty || (fy === ty && fm > tm)) return ''
  if (fy === ty) return fm === tm ? `${MONTHS[fm]} ${fy}` : `${MONTHS[fm]}–${MONTHS[tm]} ${fy}`
  return `${MONTHS[fm]} ${fy}–${MONTHS[tm]} ${ty}`
}

/**
 * The building name, if it is one. The "residence" field is free text, so it
 * sometimes holds a placeholder ("Other") or a street address typed in by the
 * host; neither belongs in a title (and a house address should not be
 * broadcast into search results).
 */
export function usableResidence(name: string | null | undefined): string | null {
  const n = name?.replace(/\s+/g, ' ').trim()
  if (!n || n.length < 3) return null
  if (/^(other|none|n\/?a|not (listed|applicable)|unknown|apartment|house)$/i.test(n)) return null
  if (/^\d/.test(n)) return null // starts with a number: a street address
  return n
}

/** The listing's title tag: at most 60 characters, no brand suffix. */
export function listingTitle(l: ListingMetaInput): string {
  const bed = bedroomLabel(l.bedrooms)
  const price = priceLabel(l.price_per_month)
  const dash = price ? ` — ${price}` : ''
  const term = termLabel(l.available_from, l.available_to)
  const place = usableResidence(l.residence_name)
  const hood = l.neighborhood?.trim()

  // The most specific form that fits wins. A building name is what tells
  // same-size listings apart, so with one, dates beat the words "Ann Arbor"
  // (and "1-bed" replaces "1-bedroom" to make room). Without one, "Ann Arbor"
  // is kept and dates are added only if they still fit.
  // Don't say it twice when the building is already called "… Ann Arbor".
  const aa = place && /ann arbor/i.test(place) ? '' : ', Ann Arbor'
  const dated = (s: string) => (term ? `${s} · ${term}` : s)
  const bedShort = l.bedrooms === 0 ? 'Studio' : l.bedrooms ? `${l.bedrooms}-bed` : 'Room'
  const bases: string[] = []
  if (place) {
    bases.push(
      dated(`${bed} sublet at ${place}${aa}${dash}`),
      dated(`${bedShort} sublet at ${place}${dash}`),
      dated(`${bedShort} at ${place}${dash}`),
      `${bed} sublet at ${place}${aa}${dash}`,
      `${bedShort} at ${place}${dash}`,
    )
  }
  if (hood) {
    bases.push(
      dated(`${bed} sublet near ${hood}, Ann Arbor${dash}`),
      `${bed} sublet near ${hood}, Ann Arbor${dash}`,
      dated(`${bed} sublet in ${hood}${dash}`),
      dated(`${bedShort} sublet in ${hood}${dash}`),
      `${bed} sublet in ${hood}${dash}`,
    )
  }
  bases.push(dated(`${bed} sublet in Ann Arbor${dash}`), `${bed} sublet in Ann Arbor${dash}`)

  return bases.find(b => b.length <= MAX_TITLE) ?? clampMeta(bases[bases.length - 1], MAX_TITLE)
}

/** The listing's meta description, at most 155 characters. */
export function listingDescription(l: ListingMetaInput): string {
  const bed = bedroomLabel(l.bedrooms)
  const place = usableResidence(l.residence_name)
  const where = l.neighborhood ? `${l.neighborhood}, Ann Arbor` : 'Ann Arbor'
  const at = place ? `at ${place} (${where})` : `in ${where}`
  const term = termLabel(l.available_from, l.available_to)
  const when = term ? `available ${term}` : 'with flexible dates'
  const price = l.price_per_month ? ` ${priceLabel(l.price_per_month).replace('/mo', ' a month')}.` : ''
  return clampMeta(
    `${bed} sublet ${at}, ${when}.${price} On Wroomly, where verified University of Michigan students carry a blue check.`,
  )
}

/**
 * Which listings belong in Google's index. Student-posted listings do; the
 * listings imported from partner property managers repeat text that already
 * lives on the manager's own site, and Google declined to index nearly all of
 * them (Search Console: "Crawled, currently not indexed"). They stay on the
 * site, browsable and linked from building pages, but are kept out of the
 * index and the sitemap so the pages that can rank are not diluted by them.
 */
export function isIndexableListing(source: string | null | undefined): boolean {
  return source === 'user'
}

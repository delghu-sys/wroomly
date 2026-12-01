/**
 * Cache tags for the public pages. Cached data is labelled with these, and
 * /api/revalidate (called by a database trigger, migration 051) expires them
 * the moment the underlying rows change, so a cached page never shows an edit,
 * takedown or suspension late.
 *
 * `listings` covers every page that shows listings or listing-derived numbers
 * (home, neighborhood/building/landing pages, rent figures). The per-row tags
 * cover a single listing page or a single public profile.
 */
export const TAG_LISTINGS = 'listings'
export const listingTag = (id: string) => `listing:${id}`
export const userTag = (id: string) => `user:${id}`

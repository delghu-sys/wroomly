import { timingSafeEqual } from 'node:crypto'
import { revalidateTag } from 'next/cache'
import { TAG_LISTINGS } from '@/lib/cache/tags'

/**
 * POST /api/revalidate  { tags: string[] }
 *
 * Called by the database (trigger `notify_site_of_change`, migration 051)
 * whenever a listing, its photos or a host's public profile changes, so the
 * cached public pages showing that row are expired at once. Hosts edit their
 * listings straight from the browser to Supabase, so the database is the only
 * place that sees every change (host edits, admin takedowns, suspensions,
 * imports, Stripe), including ones added later.
 *
 * Authenticated with `Authorization: Bearer $REVALIDATE_SECRET`, the same value
 * the trigger reads from Supabase Vault. Fails closed if the secret is unset.
 * Only known tag shapes are accepted, and expiring a tag is harmless anyway
 * (the next visitor gets a freshly rendered page).
 */

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const ALLOWED = new RegExp(`^(?:${TAG_LISTINGS}|listing:${UUID}|user:${UUID})$`)

function authorized(request: Request): boolean {
  const secret = process.env.REVALIDATE_SECRET
  if (!secret) return false
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = (await request.json().catch(() => null)) as { tags?: unknown } | null
  const tags = Array.isArray(body?.tags) ? body.tags : []
  const valid = [...new Set(tags.filter((t): t is string => typeof t === 'string' && ALLOWED.test(t)))].slice(0, 20)
  if (valid.length === 0) {
    return Response.json({ error: 'No valid tags' }, { status: 400 })
  }

  // Expire now, not stale-while-revalidate: after a takedown or suspension the
  // very next visitor must get the fresh page, never the old one.
  for (const tag of valid) revalidateTag(tag, { expire: 0 })

  return Response.json({ revalidated: valid })
}

import 'server-only'
import { createClient as createPlainClient } from '@supabase/supabase-js'

/**
 * Anonymous Supabase client with no cookies and no session: it reads exactly
 * what a signed-out visitor may read under RLS (active listings of hosts who
 * are not suspended, public profile columns, and so on).
 *
 * It exists for the cached public pages. A `'use cache'` scope cannot read
 * cookies, and must never read as a particular user anyway, or one person's
 * view would be cached and served to everyone.
 */
export function createPublicClient() {
  return createPlainClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

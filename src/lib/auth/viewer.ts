import 'server-only'
import { cache } from 'react'
import type { User as AuthUser } from '@supabase/supabase-js'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import type { User } from '@/types/database'
import { computeVerification } from '@/lib/auth/umich-verification'

export interface Viewer {
  /** The signed-in auth user, or null for a visitor. */
  authUser: AuthUser | null
  /** Their profile row (service read: includes the columns RLS hides from them). */
  profile: User | null
  unreadCount: number
}

/**
 * Who is looking at this page. Reads the session cookie, so anything that
 * calls it renders per request; on the public pages it is only called from
 * small parts inside <Suspense> (the header, the footer, the booking box), so
 * the rest of the page can be served from the cache.
 *
 * Wrapped in React `cache`, so the header, footer and page share one lookup
 * per request instead of each asking Supabase again.
 *
 * Moved here unchanged from the (app) layout, including the self-heal for a
 * missing profile row.
 */
export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createClient()

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser()

  if (!authUser) return { authUser: null, profile: null, unreadCount: 0 }

  // Own profile via the service role: `select('*')` includes columns the
  // authenticated role can no longer read (email/phone/stripe_*) after
  // migration 029, so an authenticated `*` read would be denied. This is the
  // user's own row on their own request, so service-role is safe here.
  const profileRes = await createServiceClient()
    .from('users')
    .select('*')
    .eq('id', authUser.id)
    .single()

  let profile = profileRes.data as User | null

  // Self-heal: create a profile row if one is genuinely missing (covers users
  // whose /callback insert never ran). We act ONLY on a real "no rows"
  // result — a transient read ERROR must not be read as "no row", or the
  // insert below could race a real user's row.
  const rowGenuinelyMissing =
    !profile && (!profileRes.error || profileRes.error.code === 'PGRST116')

  if (rowGenuinelyMissing) {
    const meta = (authUser.user_metadata ?? {}) as {
      full_name?: string
      university?: string
      user_type?: 'supplier' | 'consumer'
    }

    // `user_metadata` is CLIENT-MUTABLE — never trust it for trust fields.
    // `user_type` is coerced (anything but 'supplier' → 'consumer'); `admin`
    // is never accepted. Verification is computed from the same server-owned
    // Google identity data the callback uses, never from metadata.
    const effectiveType = meta.user_type === 'supplier' ? 'supplier' : 'consumer'

    const service = createServiceClient()
    const { data: authoritative } = await service.auth.admin.getUserById(authUser.id)
    const verification = computeVerification(authoritative?.user ?? authUser)

    // insert, not upsert: there is no row, and an insert can't clobber one
    // that appeared in the meantime.
    const insertRes = await service
      .from('users')
      .insert({
        id: authUser.id,
        email: authUser.email!,
        full_name: meta.full_name ?? null,
        university: meta.university ?? verification.university,
        user_type: effectiveType,
        is_verified: verification.isVerified,
        verification_method: verification.method,
      })
      .select('*')
      .single()
    profile = insertRes.data as User | null
    // A raced insert (23505) means the row now exists — read it back.
    if (!profile) {
      const reread = await service.from('users').select('*').eq('id', authUser.id).single()
      profile = reread.data as User | null
    }
  }

  // Conversation IDs the user participates in (for the unread badge).
  let unreadCount = 0
  const convoRes = await supabase
    .from('conversations')
    .select('id')
    .or(`supplier_id.eq.${authUser.id},consumer_id.eq.${authUser.id}`)

  const convoIds = ((convoRes.data ?? []) as { id: string }[]).map(c => c.id)

  if (convoIds.length > 0) {
    const unreadRes = await supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('is_read', false)
      .neq('sender_id', authUser.id)
      .in('conversation_id', convoIds)

    unreadCount = unreadRes.count ?? 0
  }

  return { authUser, profile, unreadCount }
})

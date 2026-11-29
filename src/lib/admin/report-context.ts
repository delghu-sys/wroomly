import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Everything an admin needs to act on a report: who filed it, who it is
 * about, which listing, and (for a conversation) the messages themselves.
 *
 * Runs with the SERVICE client, after the page has checked the caller is an
 * admin. The page used to query under the admin's own session and embed
 * `users.email`, a column migration 035 hides from the `authenticated`
 * role. That made the whole query fail, so the page said "no reports" while
 * reports existed.
 *
 * A "message" report carries the CONVERSATION id (that is what the report
 * button in a thread sends); a plain message id is also accepted.
 */

export interface ReportPerson {
  id: string
  name: string
  email: string | null
  isVerified: boolean
  isSuspended: boolean
  joined: string | null
}

export interface ReportContext {
  id: string
  createdAt: string
  status: 'open' | 'resolved' | 'dismissed'
  targetType: 'listing' | 'user' | 'message'
  targetId: string
  reason: string
  detail: string | null
  reporter: ReportPerson | null
  /** The person the report is about: the listing's host, the reported user, or the other side of the thread. */
  accused: ReportPerson | null
  listing: { id: string; title: string; status: string; priceCents: number | null; neighborhood: string | null; created: string } | null
  conversation: {
    id: string
    messages: { at: string; fromAccused: boolean; senderName: string; text: string }[]
  } | null
  /** Other open conversations on the same listing: other renters who may be talking to the same person. */
  otherConversations: number
  otherReports: number
}

type UserRow = { id: string; full_name: string | null; email: string | null; is_verified: boolean | null; is_suspended: boolean | null; created_at: string | null }

const person = (u: UserRow | undefined | null): ReportPerson | null =>
  u
    ? {
        id: u.id,
        name: u.full_name?.trim() || 'Unnamed user',
        email: u.email,
        isVerified: !!u.is_verified,
        isSuspended: !!u.is_suspended,
        joined: u.created_at,
      }
    : null

export async function loadReportContexts(db: SupabaseClient, limit = 100): Promise<ReportContext[]> {
  const { data: reports, error } = await db
    .from('reports')
    .select('id, created_at, status, target_type, target_id, reason, detail, reporter_id')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error(`reports query failed: ${error.message}`)
  if (!reports?.length) return []

  const out: ReportContext[] = []
  for (const r of reports) {
    let listingId: string | null = null
    let accusedId: string | null = null
    let conversation: ReportContext['conversation'] = null

    if (r.target_type === 'listing') {
      listingId = r.target_id
    } else if (r.target_type === 'user') {
      accusedId = r.target_id
    } else {
      let convId: string | null = null
      const { data: conv } = await db.from('conversations').select('id').eq('id', r.target_id).maybeSingle()
      if (conv) convId = conv.id
      else {
        const { data: msg } = await db.from('messages').select('conversation_id').eq('id', r.target_id).maybeSingle()
        convId = msg?.conversation_id ?? null
      }
      if (convId) {
        const { data: c } = await db
          .from('conversations')
          .select('id, listing_id, supplier_id, consumer_id')
          .eq('id', convId)
          .maybeSingle()
        if (c) {
          listingId = c.listing_id
          // The accused is whichever side of the thread did not file the report.
          accusedId = c.supplier_id === r.reporter_id ? c.consumer_id : c.supplier_id
          const { data: msgs } = await db
            .from('messages')
            .select('created_at, sender_id, content')
            .eq('conversation_id', c.id)
            .order('created_at', { ascending: true })
            .limit(200)
          conversation = {
            id: c.id,
            messages: (msgs ?? []).map(m => ({ at: m.created_at, fromAccused: m.sender_id === accusedId, senderName: '', text: m.content })),
          }
        }
      }
    }

    let listing: ReportContext['listing'] = null
    if (listingId) {
      const { data: l } = await db
        .from('listings')
        .select('id, title, status, price_per_month, neighborhood, created_at, supplier_id')
        .eq('id', listingId)
        .maybeSingle()
      if (l) {
        listing = { id: l.id, title: l.title, status: l.status, priceCents: l.price_per_month, neighborhood: l.neighborhood, created: l.created_at }
        accusedId ??= l.supplier_id
      }
    }

    const ids = [r.reporter_id, accusedId].filter(Boolean) as string[]
    const { data: users } = ids.length
      ? await db.from('users').select('id, full_name, email, is_verified, is_suspended, created_at').in('id', ids)
      : { data: [] as UserRow[] }
    const byId = new Map((users ?? []).map(u => [u.id, u as UserRow]))
    const reporter = person(byId.get(r.reporter_id))
    const accused = accusedId ? person(byId.get(accusedId)) : null

    if (conversation) {
      for (const m of conversation.messages) m.senderName = (m.fromAccused ? accused?.name : reporter?.name) ?? 'Unknown'
    }

    const { count: otherConversations } = listing
      ? await db
          .from('conversations')
          .select('id', { count: 'exact', head: true })
          .eq('listing_id', listing.id)
          .neq('id', conversation?.id ?? '00000000-0000-0000-0000-000000000000')
      : { count: 0 }
    const { count: otherReports } = await db
      .from('reports')
      .select('id', { count: 'exact', head: true })
      .eq('target_id', r.target_id)
      .neq('id', r.id)

    out.push({
      id: r.id,
      createdAt: r.created_at,
      status: r.status,
      targetType: r.target_type,
      targetId: r.target_id,
      reason: r.reason,
      detail: r.detail,
      reporter,
      accused,
      listing,
      conversation,
      otherConversations: otherConversations ?? 0,
      otherReports: otherReports ?? 0,
    })
  }
  return out
}

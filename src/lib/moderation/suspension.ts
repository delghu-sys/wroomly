import 'server-only'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * Which of these users are suspended. Read with the service client because
 * `users.is_suspended` is not something every page's session can read, and a
 * suspension must hide things from everyone, signed in or not.
 *
 * The database enforces the same rule on writes (migration 050); this is the
 * read side, so a suspended host's listing, profile and threads stop being
 * reachable the moment an admin clicks Suspend.
 */
export async function suspendedIds(ids: (string | null | undefined)[]): Promise<Set<string>> {
  const wanted = [...new Set(ids.filter((x): x is string => !!x))]
  if (wanted.length === 0) return new Set()
  const { data } = await createServiceClient().from('users').select('id').in('id', wanted).eq('is_suspended', true)
  return new Set((data ?? []).map(r => r.id as string))
}

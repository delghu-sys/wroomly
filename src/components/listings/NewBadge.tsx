'use client'

import { useMounted } from '@/lib/hooks/useMounted'
import { isNewListing } from '@/lib/utils/listing'

/**
 * The "New" chip on a listing card (posted in the last 72 hours).
 *
 * It appears only after mount, on purpose. Pages are prerendered and cached,
 * and reading the clock while prerendering a Client Component makes Next drop
 * everything up to the nearest Suspense boundary from the cached page: on the
 * homepage that was the whole page, leaving only the loading skeleton. Judged
 * in the browser, the chip is also right for the moment of the visit, not for
 * whenever the page was cached.
 */
export function NewBadge({ createdAt }: { createdAt: string }) {
  const mounted = useMounted()
  if (!mounted || !isNewListing(createdAt, new Date())) return null
  return (
    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-[0.08em] bg-maize-bright text-navy-deep">
      New
    </span>
  )
}

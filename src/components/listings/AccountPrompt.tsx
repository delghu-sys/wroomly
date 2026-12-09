'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'
import { track } from '@/lib/track'
import { SignInDialog } from '@/components/auth/SignInDialog'
import {
  isFromAlertEmail,
  parseSeen,
  promptDelayMs,
  promptVariant,
  rememberListing,
  type PromptVariant,
} from '@/lib/match/account-prompt'

const SEEN_KEY = 'wroomly_alert_listings'
const DISMISSED_KEY = 'wroomly_account_prompt_dismissed'

/**
 * The soft sign-up prompt for visitors who opened a listing from one of our
 * alert emails. The listing is always shown in full; this only asks, after
 * they have had time to read, whether they want an account to message hosts
 * and save places. First emailed listing: a small card at the bottom. From the
 * second on: a centered prompt. Both dismiss, and stay dismissed for the visit.
 *
 * Renders nothing for anyone who did not arrive from an email, who is already
 * signed in, or on the server (so crawlers never see it).
 */
export function AccountPrompt({ listingId }: { listingId: string }) {
  const [variant, setVariant] = useState<PromptVariant>('none')
  const ctaRef = useRef<HTMLAnchorElement>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  useEffect(() => {
    if (!isFromAlertEmail(window.location.search)) return
    let seen: string[] = []
    let dismissed = false
    try {
      seen = rememberListing(parseSeen(localStorage.getItem(SEEN_KEY)), listingId)
      localStorage.setItem(SEEN_KEY, JSON.stringify(seen))
      dismissed = sessionStorage.getItem(DISMISSED_KEY) === '1'
    } catch {
      /* storage blocked: treat as a first visit that was not dismissed */
      seen = [listingId]
    }

    const decide = () =>
      promptVariant({
        fromAlert: true,
        // The root layout sets this from the session cookie before hydration.
        signedIn: document.documentElement.dataset.auth === 'in',
        dismissedThisSession: dismissed,
        listingsOpened: seen.length,
      })

    const first = decide()
    if (first === 'none') return
    const timer = window.setTimeout(() => {
      const v = decide() // re-check: they may have signed in meanwhile
      if (v === 'none') return
      setVariant(v)
      track('account_prompt_shown', { variant: v })
    }, promptDelayMs(first))
    return () => window.clearTimeout(timer)
  }, [listingId])

  function dismiss() {
    track('account_prompt_dismissed', { variant })
    try {
      sessionStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      /* ignore */
    }
    setVariant('none')
  }

  useEffect(() => {
    if (variant !== 'modal') return
    ctaRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dismiss()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant])

  const dialog = (
    <SignInDialog
      open={dialogOpen}
      onOpenChange={setDialogOpen}
      title="Create your free account"
      description="Message hosts and save places. It takes under a minute, and you'll come right back to this listing."
      next={`/listings/${listingId}`}
      source="prompt"
    />
  )

  if (variant === 'none') return dialog

  const next = `/listings/${listingId}`
  const body = (
    <>
      <h2 id="account-prompt-title" className="font-display text-xl sm:text-2xl tracking-tight text-ink">
        Create a free account to message hosts and save places.
      </h2>
      <p className="mt-2 text-[14px] text-ink-soft leading-relaxed">
        It takes under a minute. Sign in with your UMich Google account and you get the blue check, so hosts know you&apos;re a real student.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Link
          ref={ctaRef}
          href={`/sign-up?next=${encodeURIComponent(next)}`}
          onClick={e => {
            // Plain click: sign in right here instead of leaving the listing.
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
            e.preventDefault()
            track('account_prompt_clicked', { variant })
            setVariant('none')
            setDialogOpen(true)
          }}
          className="inline-flex items-center justify-center h-11 px-6 rounded-full bg-navy-deep text-maize-bright text-sm font-semibold hover:bg-navy-deep/90 transition"
        >
          Create a free account
        </Link>
        <Link
          href={`/sign-in?next=${encodeURIComponent(next)}`}
          className="text-sm text-navy underline underline-offset-2 hover:text-gold-deep"
        >
          I have an account
        </Link>
        <button type="button" onClick={dismiss} className="text-sm text-ink-muted hover:text-ink">
          Keep browsing
        </button>
      </div>
    </>
  )

  if (variant === 'sheet') {
    return (
      <>
      {dialog}
      <div
        role="dialog"
        aria-labelledby="account-prompt-title"
        data-testid="account-prompt"
        data-variant="sheet"
        className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-2 motion-safe:animate-fade-up"
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close"
          className="absolute top-3 right-3 w-8 h-8 inline-flex items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-black/5"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="pr-6">{body}</div>
      </div>
      </>
    )
  }

  return (
    <>
    {dialog}
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-testid="account-prompt" data-variant="modal">
      <div className="absolute inset-0 bg-navy-deep/60 backdrop-blur-sm" onClick={dismiss} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-prompt-title"
        className="relative w-full max-w-md rounded-3xl border border-line bg-surface p-6 sm:p-8 shadow-2 motion-safe:animate-fade-up"
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close"
          className="absolute top-3 right-3 w-8 h-8 inline-flex items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-black/5"
        >
          <X className="w-4 h-4" />
        </button>
        {body}
      </div>
    </div>
    </>
  )
}

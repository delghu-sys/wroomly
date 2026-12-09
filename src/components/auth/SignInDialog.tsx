'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { BadgeCheck, X } from 'lucide-react'
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton'
import { OauthConsent } from '@/components/auth/OauthConsent'
import { useFocusTrap } from '@/lib/hooks/useFocusTrap'
import { useMounted } from '@/lib/hooks/useMounted'
import { track } from '@/lib/track'

export interface SignInDialogListing {
  title: string
  /** Pre-formatted, e.g. "$1,350/mo". */
  price?: string | null
  imageUrl?: string | null
}

interface SignInDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Short eyebrow above the title, e.g. "Free account". */
  eyebrow?: string
  title: string
  description: string
  /** Same-site path to land on after Google (already a path, never a URL). */
  next: string
  /** What the visitor was doing, for the funnel: 'message_host', 'save', 'prompt'. */
  source: string
  /** The place they were about to act on; shown so the dialog feels anchored to it. */
  listing?: SignInDialogListing
}

const spring = { type: 'spring' as const, stiffness: 260, damping: 28 }

/**
 * Sign in or sign up without leaving the page, at the moment of intent.
 *
 * Same card, backdrop, motion and focus handling as the inquiry modal, so the
 * two feel like one family. Tick the 18+/Terms box, tap "Continue with your
 * UMich Google", and Google returns the visitor to this same listing. Same
 * clickwrap, same `accepted=1` handoff and same server-side UMich check as the
 * sign-up page; only the surface is new. New accounts default to renter, which
 * is what someone messaging or saving is; hosts come in through "List your place".
 */
export function SignInDialog({
  open,
  onOpenChange,
  eyebrow = 'Free account',
  title,
  description,
  next,
  source,
  listing,
}: SignInDialogProps) {
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const mounted = useMounted()
  const reduce = useReducedMotion()
  const ref = useFocusTrap<HTMLDivElement>(open)

  // Closing always starts the next open clean.
  const close = () => {
    setError('')
    onOpenChange(false)
  }

  useEffect(() => {
    if (open) track('signin_dialog_opened', { source })
  }, [open, source])

  // Lock page scroll and close on Escape while open.
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      document.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!mounted) return null
  const q = encodeURIComponent(next)

  // Portal to <body>: the booking sidebar uses backdrop-blur, which would
  // otherwise trap a position:fixed child inside the card (same reason the
  // inquiry modal portals).
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.button
            type="button"
            aria-label="Close"
            tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={close}
            className="absolute inset-0 bg-navy-deep/55 backdrop-blur-sm cursor-default"
          />

          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby="signin-dialog-title"
            data-testid="signin-dialog"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 8 }}
            transition={spring}
            className="relative w-full max-w-[26rem] max-h-[92dvh] overflow-y-auto overscroll-contain rounded-3xl bg-surface border border-line shadow-glow-navy-strong"
          >
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-ink-muted/10 transition-all duration-200 active:scale-95"
            >
              <X className="w-4 h-4" strokeWidth={2.25} />
            </button>

            <div className="px-6 sm:px-7 pt-7 pb-6">
              <p className="text-[10px] uppercase tracking-[0.22em] text-gold-deep font-bold mb-2.5">
                {eyebrow}
              </p>
              <h2
                id="signin-dialog-title"
                className="font-display text-[1.65rem] leading-[1.1] tracking-tight text-ink pr-8"
              >
                {title}
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{description}</p>

              {listing && (
                <div className="mt-5 flex items-center gap-3 rounded-2xl border border-line bg-[oklch(0.97_0.008_75)] p-2.5">
                  {listing.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={listing.imageUrl}
                      alt=""
                      className="w-14 h-14 rounded-xl object-cover shrink-0 bg-line"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl shrink-0 bg-maize-soft" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-ink leading-snug line-clamp-2">
                      {listing.title}
                    </p>
                    {listing.price && (
                      <p className="text-[12.5px] text-ink-muted mt-0.5">{listing.price}</p>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-6 space-y-3">
                <OauthConsent agreed={agreed} onChange={setAgreed} />
                <GoogleAuthButton
                  intendedType="consumer"
                  next={next}
                  umich
                  accepted={agreed}
                  disabled={!agreed}
                  onError={setError}
                  onStart={() => track('signin_google_started', { source })}
                  label="Continue with your UMich Google"
                />
                {error && (
                  <p role="alert" className="text-[13px] text-[oklch(0.55_0.20_25)] text-center">
                    {error}
                  </p>
                )}
              </div>

              <p className="mt-4 flex items-start justify-center gap-1.5 text-[12px] leading-snug text-ink-muted text-center">
                <BadgeCheck className="w-3.5 h-3.5 mt-px shrink-0 text-[#2F6BFF]" aria-hidden="true" />
                <span>Your @umich.edu login adds the blue UMich verified check, so hosts know you are a real student.</span>
              </p>

              <div className="mt-5 pt-5 border-t border-line/70 flex items-center justify-center gap-x-3 text-[13px] text-ink-soft">
                <Link
                  href={`/sign-in?next=${q}`}
                  className="font-medium text-ink underline underline-offset-4 decoration-line hover:decoration-gold-deep transition-colors"
                >
                  Sign in with email
                </Link>
                <span className="text-line" aria-hidden="true">
                  |
                </span>
                <Link
                  href={`/sign-up?next=${q}`}
                  className="font-medium text-ink underline underline-offset-4 decoration-line hover:decoration-gold-deep transition-colors"
                >
                  Not at UMich? Sign up
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

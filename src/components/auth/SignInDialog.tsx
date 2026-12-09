'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton'
import { OauthConsent } from '@/components/auth/OauthConsent'
import { track } from '@/lib/track'

interface SignInDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  /** Same-site path to land on after Google (already a path, never a URL). */
  next: string
  /** What the visitor was doing, for the funnel: 'message_host', 'save', 'prompt'. */
  source: string
}

/**
 * Sign in or sign up without leaving the page, at the moment of intent.
 *
 * Until now "Message host" and "Save" sent people to a separate sign-in page
 * and, in two places, dropped the listing they were on. This keeps them where
 * they are: tick the 18+/Terms box, tap "Continue with your UMich Google", and
 * Google returns them to this same listing. Same clickwrap, same `accepted=1`
 * handoff and same server-side UMich check as the sign-up page; only the
 * surface is new. New accounts default to renter, which is what someone
 * messaging or saving is; hosts come in through "List your place".
 */
export function SignInDialog({ open, onOpenChange, title, description, next, source }: SignInDialogProps) {
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) track('signin_dialog_opened', { source })
  }, [open, source])

  const q = encodeURIComponent(next)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto w-12 h-12 rounded-2xl bg-maize/30 flex items-center justify-center mb-2">
            <ShieldCheck className="w-5 h-5 text-navy" />
          </div>
          <DialogTitle className="text-center font-display text-xl">{title}</DialogTitle>
          <DialogDescription className="text-center">{description}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 mt-1">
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
            <p role="alert" className="text-[13px] text-red-600 text-center">
              {error}
            </p>
          )}
          <p className="text-center text-[12px] text-ink-muted leading-snug">
            Your @umich.edu login gets you the blue <span className="text-[#2F6BFF] font-semibold">✓ UMich verified</span>{' '}
            check, so hosts know you&apos;re a real student.
          </p>
          <p className="text-center text-[13px] text-ink-soft">
            <Link href={`/sign-in?next=${q}`} className="text-navy underline underline-offset-2 hover:text-gold-deep">
              Sign in with email
            </Link>
            <span className="mx-2 text-ink-muted" aria-hidden="true">
              ·
            </span>
            <Link href={`/sign-up?next=${q}`} className="text-navy underline underline-offset-2 hover:text-gold-deep">
              Not at UMich? Sign up
            </Link>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}

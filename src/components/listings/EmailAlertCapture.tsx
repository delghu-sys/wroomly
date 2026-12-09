'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { BellRing, Check, Loader2 } from 'lucide-react'
import { track } from '@/lib/track'
import type { QuickAlertContext } from '@/lib/match/quick-alert'

interface EmailAlertCaptureProps {
  /** What the visitor was looking at; the server turns it into the alert. */
  context: QuickAlertContext
  heading: string
  blurb: string
  className?: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * One field, no account: "email me new sublets like this".
 *
 * Posts to /api/match/alerts (the same pipeline as the Match chat), with the
 * listing or search the visitor is on as the context. Most visitors leave
 * without ever signing up; an address is a far smaller ask than an account and
 * is something we can reach them on when a match appears.
 */
export function EmailAlertCapture({ context, heading, blurb, className = '' }: EmailAlertCaptureProps) {
  const inputId = useId()
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)
  const where = context.kind === 'listing' ? 'listing_page' : 'search_page'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (state === 'sending') return
    const address = email.trim()
    if (!EMAIL_RE.test(address)) {
      setError('Enter a valid email address.')
      return
    }
    setError(null)
    setState('sending')
    try {
      const res = await fetch('/api/match/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address, quick: context }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(res.status === 429 ? 'Too many tries for that address. Please try again later.' : (data.error ?? 'Something went wrong.'))
      }
      track('quick_alert_created', { where })
      setState('done')
    } catch (err) {
      track('quick_alert_failed', { where })
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setState('idle')
    }
  }

  return (
    <section
      aria-labelledby={`${inputId}-title`}
      data-testid="email-alert-capture"
      className={`rounded-3xl border border-line bg-surface p-6 sm:p-7 ${className}`}
    >
      <div className="flex items-start gap-4">
        <span className="hidden sm:flex w-11 h-11 shrink-0 items-center justify-center rounded-2xl bg-navy-deep text-maize-bright">
          <BellRing className="w-5 h-5" strokeWidth={1.75} />
        </span>
        <div className="flex-1 min-w-0">
          {state === 'done' ? (
            <div role="status" aria-live="polite">
              <p id={`${inputId}-title`} className="font-display text-xl tracking-tight text-ink flex items-center gap-2">
                <Check className="w-5 h-5 text-emerald-600" strokeWidth={2.5} /> You&apos;re on the list.
              </p>
              <p className="mt-1.5 text-[14px] text-ink-soft leading-relaxed">
                We sent a confirmation to {email.trim()}. You&apos;ll get at most one email a day, and only when something new fits.
              </p>
              {/* Hidden for anyone already signed in (see .auth-hint-out). */}
              <div className="auth-hint-out mt-4">
                <Link
                  href="/sign-up"
                  onClick={() => track('account_prompt_clicked', { variant: 'alert_confirmation' })}
                  className="inline-flex items-center justify-center h-10 px-5 rounded-full bg-navy-deep text-maize-bright text-sm font-semibold hover:bg-navy-deep/90 transition"
                >
                  Create a free account to message hosts
                </Link>
              </div>
            </div>
          ) : (
            <>
              <h2 id={`${inputId}-title`} className="font-display text-xl tracking-tight text-ink">
                {heading}
              </h2>
              <p className="mt-1.5 text-[14px] text-ink-soft leading-relaxed">{blurb}</p>
              <form onSubmit={submit} noValidate className="mt-4 flex flex-col sm:flex-row gap-2.5">
                <label htmlFor={inputId} className="sr-only">
                  Your email address
                </label>
                <input
                  id={inputId}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@umich.edu"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${inputId}-error` : undefined}
                  className="flex-1 min-w-0 h-11 px-4 rounded-full bg-white border border-line text-[15px] text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-maize-bright/60"
                />
                <button
                  type="submit"
                  disabled={state === 'sending'}
                  className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-navy-deep text-maize-bright text-sm font-semibold hover:bg-navy-deep/90 transition disabled:opacity-60"
                >
                  {state === 'sending' ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Email me
                </button>
              </form>
              {error && (
                <p id={`${inputId}-error`} role="alert" className="mt-2 text-[13px] text-red-600">
                  {error}
                </p>
              )}
              <p className="mt-3 text-[12px] text-ink-muted">
                No account needed. One email a day at most. Unsubscribe in one click.
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

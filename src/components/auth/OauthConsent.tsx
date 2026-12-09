'use client'

import Link from 'next/link'
import { Checkbox } from '@/components/ui/checkbox'

/**
 * The 18+ / Terms / Privacy clickwrap box that must be ticked before any
 * "Continue with Google" button is enabled. One component, so the sign-up page
 * and the in-page sign-in dialog can never show different legal wording.
 */
export function OauthConsent({
  agreed,
  onChange,
}: {
  agreed: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="flex items-start gap-2.5 cursor-pointer select-none rounded-2xl border border-line bg-surface px-4 py-3">
      <Checkbox
        checked={agreed}
        onCheckedChange={c => onChange(c === true)}
        className="mt-0.5 data-[state=checked]:bg-navy-deep data-[state=checked]:border-navy-deep"
      />
      <span className="text-[13px] text-ink-soft leading-snug">
        I am 18 or older and I agree to the{' '}
        <Link
          href="/terms"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-ink hover:text-gold-deep underline-offset-4 underline"
        >
          Terms of Service
        </Link>{' '}
        and{' '}
        <Link
          href="/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-ink hover:text-gold-deep underline-offset-4 underline"
        >
          Privacy Policy
        </Link>
        .
      </span>
    </label>
  )
}

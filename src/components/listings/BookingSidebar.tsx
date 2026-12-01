'use client'

import { motion } from 'motion/react'
import Link from 'next/link'
import { Calendar, ShieldCheck } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { formatCents } from '@/lib/utils/listing'
import { PAYMENTS_ENABLED } from '@/lib/config'
import { InquiryForm } from './InquiryForm'
import { Button } from '@/components/ui/button'
import { FeeNote } from '@/components/brand/FeeNote'
import type { ListingWithDetails } from '@/types/database'

interface BookingSidebarProps {
  listing: ListingWithDetails
  authUser: { id: string } | null
  isOwner: boolean
  existingInquiry: { id: string; status: string } | null
  conversationId: string | null
  hasPaid: boolean
  /**
   * Rendered as the <Suspense> fallback on the cached listing page while the
   * server looks up the viewer. Signed-out visitors (no session cookie, see
   * the auth hint in the root layout) already get the real sign-in buttons;
   * signed-in ones get a placeholder of the same size.
   */
  pending?: boolean
}

const spring = { type: 'spring' as const, stiffness: 100, damping: 20 }

export function BookingSidebar({
  listing,
  authUser,
  isOwner,
  existingInquiry,
  conversationId,
  hasPaid,
  pending = false,
}: BookingSidebarProps) {
  // "Closed" suppresses the inquiry/payment CTAs and shows a generic
  // "no longer available" message. Skip it when the current viewer is
  // the consumer who paid — they should see the InquiryForm's "Booking
  // confirmed" state with a link back to their host chat, not a stark
  // "this place has been rented" message that reads as if they lost it.
  const closed =
    (listing.status === 'rented' || listing.status === 'swapped') && !hasPaid

  return (
    <motion.div
      // Only the first version on screen animates in: when the real sidebar
      // replaces the pending one it must not slide in a second time.
      initial={pending ? { opacity: 0, y: 24 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
      // Cap height to the viewport minus the sticky offset + a small gap;
      // overflow-y:auto inside lets the sidebar scroll independently when
      // the inquiry form + price stack + trust line exceed available space
      // (which happens at common laptop heights). Without this the submit
      // button is unreachable on shorter screens.
      className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-3xl"
    >
      <div
        className="relative rounded-3xl overflow-hidden border border-line bg-white/85 backdrop-blur-xl"
        style={{
          boxShadow:
            'inset 0 1px 0 oklch(1 0 0 / 0.85), 0 28px 70px color-mix(in oklab, var(--maize-bright) 22%, transparent), 0 8px 24px color-mix(in oklab, var(--navy-deep) 6%, transparent)',
        }}
      >

        <div className="relative p-6 space-y-5">
          {closed ? (
            <div className="rounded-2xl p-5 text-center bg-[oklch(0.97_0.04_25)] border border-[oklch(0.85_0.10_25)]">
              <p className="font-display text-xl text-ink leading-tight">
                This place has been rented
              </p>
              <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
                This listing is no longer available.
              </p>
              {existingInquiry?.status === 'accepted' && conversationId && (
                <Link href={`/messages/${conversationId}`} className="block mt-4">
                  <Button className="w-full h-11 rounded-full bg-navy-deep text-maize-bright hover:bg-navy-deep/90 transition-all duration-300 active:scale-[0.98]">
                    Open chat
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            <>
              {/* Price block — display font */}
              {listing.price_per_month && (
                <div>
                  <p className="text-[10px] uppercase tracking-[0.18em] text-ink-muted font-semibold mb-1.5">
                    From
                  </p>
                  <div className="flex items-baseline gap-1.5">
                    <p
                      className="font-display tracking-tight leading-none"
                      style={{
                        color: 'var(--navy-deep)',
                        fontSize: 'clamp(2.5rem, 5.5vw, 3.25rem)',
                      }}
                    >
                      {formatCents(listing.price_per_month)}
                    </p>
                    <span className="font-sans text-base font-normal text-ink-muted">
                      /mo
                    </span>
                  </div>
                  {listing.deposit_amount && (
                    <p className="text-[12.5px] text-ink-muted mt-2">
                      + {formatCents(listing.deposit_amount)} deposit
                    </p>
                  )}
                  {PAYMENTS_ENABLED ? (
                    <>
                      <p className="mt-2">
                        <FeeNote variant="inline" />
                      </p>
                      <p className="text-[11.5px] text-ink-muted leading-snug mt-3 pt-3 border-t border-line/60">
                        Wroomly charges your first month + deposit at booking.
                        You&rsquo;ll pay your host directly for months 2 onward.
                      </p>
                    </>
                  ) : (
                    // Matching-only launch: rent + deposit are arranged
                    // directly between renter and host after they connect.
                    <p className="text-[11.5px] text-ink-muted leading-snug mt-3 pt-3 border-t border-line/60">
                      Rent and deposit are arranged directly with the host.
                      Send an inquiry to get connected.
                    </p>
                  )}
                </div>
              )}

              {/* Date range — clean formatted strip */}
              <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-[oklch(0.97_0.008_75)] border border-line">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: 'var(--navy-deep)',
                    color: 'var(--maize-bright)',
                  }}
                >
                  <Calendar size={16} />
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.18em] text-ink-muted font-semibold">
                    Available
                  </p>
                  <p className="font-display text-sm tracking-tight text-ink mt-0.5">
                    {format(parseISO(listing.available_from), 'MMM d')} —{' '}
                    {format(parseISO(listing.available_to), 'MMM d, yyyy')}
                  </p>
                </div>
              </div>

              {pending ? (
                <>
                  <div className="auth-hint-out">
                    <InquiryForm
                      listing={listing}
                      authUser={null}
                      isOwner={false}
                      existingInquiry={null}
                      conversationId={null}
                      hasPaid={false}
                    />
                  </div>
                  <div className="auth-hint-in" aria-hidden>
                    <div className="flex flex-col gap-3">
                      <div className="h-12 rounded-full bg-navy-soft/70" />
                      <div className="h-4 w-2/3 mx-auto rounded-full bg-navy-soft/50" />
                    </div>
                  </div>
                </>
              ) : (
                <InquiryForm
                  listing={listing}
                  authUser={authUser}
                  isOwner={isOwner}
                  existingInquiry={existingInquiry}
                  conversationId={conversationId}
                  hasPaid={hasPaid}
                />
              )}

              {/* Trust line */}
              {listing.type === 'sublet' && (
                <div className="pt-3 mt-1 flex items-center justify-center gap-1.5 border-t border-line/70">
                  <ShieldCheck
                    size={13}
                    className="text-gold-deep shrink-0"
                  />
                  <p className="text-[11.5px] text-ink-muted leading-snug tracking-tight">
                    {PAYMENTS_ENABLED ? (
                      <>
                        Secure payments via{' '}
                        <span className="font-semibold text-ink-soft">Stripe</span>
                        , with rent held in escrow until move-in.
                      </>
                    ) : (
                      <>
                        Verified UMich students carry a{' '}
                        <span className="font-semibold text-ink-soft">blue check</span>.
                      </>
                    )}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </motion.div>
  )
}

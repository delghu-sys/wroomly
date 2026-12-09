import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createOrUpdateAlert, addToWaitlist } from '@/lib/match/alerts'
import { normalizeProfile, humanizeProfile } from '@/lib/match/profile'
import { sendEmail } from '@/lib/email/send'
import { matchWelcomeEmail, unsubscribeUrl } from '@/lib/email/match-template'
import { allowMatchRequest, ALERT_LIMITS } from '@/lib/match/rate-limit'
import { quickAlertProfile, quickAlertSource } from '@/lib/match/quick-alert'
import { ANN_ARBOR_NEIGHBORHOODS } from '@/lib/constants'


/**
 * POST /api/match/alerts
 *
 * Creates (or refreshes) a Wroomly Match alert from the concierge chat's
 * weighted profile. Single opt-in: the renter typed their own email, so it
 * activates immediately and we send a welcome email with manage + unsubscribe
 * links. The opt-in also joins the renter launch list.
 *
 * Two callers:
 *  - the Match chat, which sends a full `profile` + transcript;
 *  - the one-field "email me new sublets" capture on listing and search pages,
 *    which sends only a small `quick` context (what they were looking at). That
 *    path never overwrites an existing active alert and never hands back the
 *    manage token: the form only collects an address, and returning a token to
 *    whoever typed an email would let them manage someone else's alert.
 *
 * Public + anonymous, so it must work for strangers typing someone else's
 * address. Two rules follow from that:
 *  - the manage token is NEVER returned in the response; it only goes to the
 *    address itself, by email (the welcome email's manage / unsubscribe links);
 *  - an address that already has an alert is never modified or re-activated
 *    here. The response is identical either way, and the owner is emailed their
 *    manage link instead.
 */
const quickSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('listing'),
    neighborhood: z.string().max(80).nullish(),
    pricePerMonthCents: z.number().int().positive().max(10_000_000).nullish(),
    bedrooms: z.number().int().min(0).max(10).nullish(),
  }),
  z.object({
    kind: z.literal('search'),
    filters: z.record(z.string().max(40), z.string().max(200).optional()).optional(),
  }),
])

const bodySchema = z.object({
  email: z.string().email().max(200),
  // Validated loosely here; normalizeProfile is the real guard.
  profile: z.unknown().optional(),
  transcript: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(2000),
      }),
    )
    .max(60)
    .optional()
    .default([]),
  frequency: z.enum(['instant', 'daily']).optional(),
  quick: quickSchema.optional(),
}).refine(b => b.profile !== undefined || b.quick !== undefined)

export async function POST(request: Request) {
  let body: z.infer<typeof bodySchema>
  try {
    body = bodySchema.parse(await request.json())
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  // This endpoint emails a caller-supplied address, so it's an email-bomb / spam
  // vector if left uncapped. Cap per target email (a victim can't be hit
  // repeatedly) and globally (bounds total send volume). Keyed on the
  // normalized email so casing/whitespace can't bypass the per-address cap.
  const emailKey = body.email.trim().toLowerCase()
  if (!(await allowMatchRequest({ bucket: 'alerts', identifier: emailKey }, ALERT_LIMITS))) {
    return NextResponse.json(
      { error: 'Too many requests for this email. Please try again later.' },
      { status: 429 },
    )
  }

  const quick = body.quick
  const profile = quick
    ? normalizeProfile(quickAlertProfile(quick, new Set<string>(ANN_ARBOR_NEIGHBORHOODS)))
    : normalizeProfile(body.profile)

  let alert
  let unchanged = false
  try {
    const res = await createOrUpdateAlert({
      email: body.email,
      profile,
      transcript: body.transcript,
      // A digest, not one email per listing: fewer unsubscribes for a visitor
      // who only typed an address.
      frequency: quick ? 'daily' : body.frequency,
      source: quick ? quickAlertSource(quick) : 'match_page',
    })
    alert = res.alert
    unchanged = !!res.unchanged
  } catch (err) {
    console.error('[match/alerts] create failed', err)
    return NextResponse.json(
      { error: 'Could not save your alert. Please try again.' },
      { status: 500 },
    )
  }

  // Already subscribed and active via the quick form: nothing to change and
  // nothing to send. Answer exactly like a fresh signup so the form can't be
  // used to probe which addresses are on the list.
  if (unchanged && quick && alert.status === 'active') return NextResponse.json({ ok: true })

  // Opt-in doubles as joining the launch list (best-effort, non-blocking).
  // Skipped for an address that already has an alert: it is already on it.
  if (!unchanged) await addToWaitlist(body.email, quick ? quickAlertSource(quick) : 'match')

  // Welcome / confirmation email (fire-and-forget — the alert is already saved).
  // For an address that already has an alert this carries the EXISTING alert's
  // summary and manage link, and goes only to that address: the way an owner
  // who started over gets back to their settings.
  const shown = unchanged ? normalizeProfile(alert.profile) : profile
  void (async () => {
    const { subject, html } = matchWelcomeEmail({
      tags: humanizeProfile(shown),
      summary: shown.summary,
      token: alert.manage_token,
    })
    await sendEmail({
      to: alert.email,
      subject,
      html,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl(alert.manage_token)}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    })
  })()

  // Never the manage token: whoever typed the address may not own it.
  if (quick || unchanged) return NextResponse.json({ ok: true })
  return NextResponse.json({ ok: true, tags: humanizeProfile(profile) })
}

/**
 * When to ask someone who clicked a listing link in one of our alert emails to
 * create an account.
 *
 * They are our warmest visitors: they asked for this email. So the first place
 * they open is shown in full with a small, dismissible bottom card. A second
 * place from an email gets a centered prompt, still dismissible. Nothing here
 * ever hides a listing; the real gate is messaging a host, which already needs
 * an account.
 *
 * Pure (no DOM, no storage) so the rules are unit-tested; the component feeds
 * it what it read from the browser.
 */

export type PromptVariant = 'none' | 'sheet' | 'modal'

/** The marker our alert emails add to every listing link. */
export const ALERT_REF_PARAM = 'from'
export const ALERT_REF_VALUE = 'alert'

/** How many different email-linked listings we remember in the browser. */
export const MAX_REMEMBERED = 20

export function isFromAlertEmail(search: string): boolean {
  try {
    return new URLSearchParams(search).get(ALERT_REF_PARAM) === ALERT_REF_VALUE
  } catch {
    return false
  }
}

/** Add this listing to the remembered set (oldest dropped past the cap). */
export function rememberListing(seen: readonly string[], listingId: string): string[] {
  if (seen.includes(listingId)) return [...seen]
  return [...seen, listingId].slice(-MAX_REMEMBERED)
}

export function parseSeen(raw: string | null): string[] {
  if (!raw) return []
  try {
    const v: unknown = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-MAX_REMEMBERED) : []
  } catch {
    return []
  }
}

export function promptVariant(opts: {
  fromAlert: boolean
  signedIn: boolean
  dismissedThisSession: boolean
  /** Distinct email-linked listings opened, counting this one. */
  listingsOpened: number
}): PromptVariant {
  if (!opts.fromAlert || opts.signedIn || opts.dismissedThisSession) return 'none'
  return opts.listingsOpened >= 2 ? 'modal' : 'sheet'
}

/** How long to wait before showing it: long enough to read the listing first. */
export function promptDelayMs(variant: PromptVariant): number {
  return variant === 'modal' ? 1500 : variant === 'sheet' ? 6000 : 0
}

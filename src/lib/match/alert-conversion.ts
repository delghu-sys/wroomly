/**
 * How many of the addresses captured by the one-field email alert later became
 * accounts. Pure, so the matching rules (case, whitespace, duplicates) are
 * tested; the admin page only fetches the two lists.
 */
export interface AlertConversion {
  /** Distinct addresses captured. */
  captured: number
  /** Of those, how many now belong to an account. */
  converted: number
  /** converted / captured, or null when nothing was captured. */
  rate: number | null
}

const norm = (e: string) => e.trim().toLowerCase()

export function alertConversion(alertEmails: readonly string[], userEmails: readonly string[]): AlertConversion {
  const captured = new Set(alertEmails.map(norm).filter(Boolean))
  const users = new Set(userEmails.map(norm))
  let converted = 0
  for (const e of captured) if (users.has(e)) converted++
  return { captured: captured.size, converted, rate: captured.size ? converted / captured.size : null }
}

import { test, expect } from '@playwright/test'

/**
 * The one-field "email me new sublets" capture on /listings. The API call is
 * stubbed on purpose: this must never create a real alert or send a real email.
 */

test('search page offers an email alert and sends the filters it is looking at', async ({ page }) => {
  let body: { email: string; quick: { kind: string; filters?: Record<string, string> } } | null = null
  await page.route('**/api/match/alerts', async route => {
    body = route.request().postDataJSON()
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
  })

  await page.goto('/listings?neighborhood=Kerrytown&max_price=1500')
  const box = page.getByTestId('email-alert-capture')
  await expect(box).toBeVisible()

  // A bad address is rejected in the browser, with no request sent.
  await box.getByLabel('Your email address').fill('not-an-email')
  await box.getByRole('button', { name: 'Email me' }).click()
  await expect(box.getByRole('alert')).toContainText('valid email')
  expect(body).toBeNull()

  await box.getByLabel('Your email address').fill('visitor@example.com')
  await box.getByRole('button', { name: 'Email me' }).click()
  await expect(box.getByRole('status')).toContainText("You're on the list")

  expect(body).toMatchObject({
    email: 'visitor@example.com',
    quick: { kind: 'search', filters: { neighborhood: 'Kerrytown', max_price: '1500' } },
  })
})

test('a server error shows a message and lets them try again', async ({ page }) => {
  await page.route('**/api/match/alerts', route =>
    route.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"Too many requests."}' }),
  )
  await page.goto('/listings')
  const box = page.getByTestId('email-alert-capture')
  await box.getByLabel('Your email address').fill('visitor@example.com')
  await box.getByRole('button', { name: 'Email me' }).click()
  await expect(box.getByRole('alert')).toContainText('Too many tries')
  await expect(box.getByRole('button', { name: 'Email me' })).toBeEnabled()
})

test('a listing page offers alerts for similar places', async ({ page }) => {
  await page.goto('/listings')
  const href = await page.locator('a[href^="/listings/"]').evaluateAll(links =>
    links.map(a => a.getAttribute('href')).find(h => /\/listings\/[0-9a-f-]{36}$/.test(h ?? '')),
  )
  test.skip(!href, 'no live listings to open')
  await page.goto(href as string)
  await expect(page.getByTestId('email-alert-capture')).toContainText('Want more places like this?')
})

/**
 * The soft sign-up prompt for visitors who arrive from an alert email
 * (?from=alert). The listing is always shown; the prompt only asks.
 */
async function twoListingPaths(page: import('@playwright/test').Page): Promise<string[]> {
  await page.goto('/listings')
  const hrefs = await page.locator('a[href^="/listings/"]').evaluateAll(links => [
    ...new Set(
      links.map(a => a.getAttribute('href')).filter((h): h is string => /\/listings\/[0-9a-f-]{36}$/.test(h ?? '')),
    ),
  ])
  return hrefs.slice(0, 2)
}

test('opening a listing from an alert email: small card first, centered prompt on the second', async ({ page }) => {
  const [first, second] = await twoListingPaths(page)
  test.skip(!first || !second, 'need two live listings')

  await page.goto(`${first}?from=alert`)
  // The listing itself is fully visible, with a card that arrives after a few seconds.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const sheet = page.getByTestId('account-prompt')
  await expect(sheet).toHaveAttribute('data-variant', 'sheet', { timeout: 12_000 })
  await expect(sheet.getByRole('link', { name: 'Create a free account' })).toHaveAttribute(
    'href',
    new RegExp(`^/sign-up\\?next=${encodeURIComponent(first).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
  )

  // A different emailed listing, in a fresh visit, gets the centered prompt.
  await page.evaluate(() => sessionStorage.clear())
  await page.goto(`${second}?from=alert`)
  const modal = page.getByTestId('account-prompt')
  await expect(modal).toHaveAttribute('data-variant', 'modal', { timeout: 8_000 })

  // Dismissing keeps it away for the rest of the visit, and the listing is still there.
  await modal.getByRole('button', { name: 'Keep browsing' }).click()
  await expect(modal).toHaveCount(0)
  await page.goto(`${first}?from=alert`)
  await page.waitForTimeout(7_000)
  await expect(page.getByTestId('account-prompt')).toHaveCount(0)
})

test('a normal visit to a listing never shows the sign-up prompt', async ({ page }) => {
  const [first] = await twoListingPaths(page)
  test.skip(!first, 'need a live listing')
  await page.goto(first)
  await page.waitForTimeout(7_000)
  await expect(page.getByTestId('account-prompt')).toHaveCount(0)
})

/**
 * Signing in at the moment of intent: the inquiry button reads "Send inquiry"
 * for everyone; when signed out, clicking it opens a sign-in dialog on the
 * listing instead of leaving for another page. Google is never actually launched.
 */
test('signed-out "Send inquiry" opens an in-page dialog that returns to the same listing', async ({ page }) => {
  const [first] = await twoListingPaths(page)
  test.skip(!first, 'need a live listing')
  await page.goto(first)

  // The button never announces that you need to sign in.
  await expect(page.getByText('Sign in to inquire')).toHaveCount(0)
  await page.getByRole('button', { name: 'Send inquiry' }).first().click()

  const dialog = page.getByTestId('signin-dialog')
  await expect(dialog).toContainText('Message this host')
  await expect(page).toHaveURL(new RegExp(`${first}$`)) // did not navigate away

  // Three equal choices; the 18+/Terms box only appears once Google is picked.
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await expect(dialog.getByRole('link', { name: 'Sign in with email' })).toHaveAttribute(
    'href',
    `/sign-in?next=${encodeURIComponent(first)}`,
  )
  await expect(dialog.getByRole('link', { name: 'Sign up (not at UMich)' })).toHaveAttribute(
    'href',
    `/sign-up?next=${encodeURIComponent(first)}`,
  )
  await dialog.getByRole('button', { name: 'Continue with your UMich Google' }).click()
  const google = dialog.getByRole('button', { name: 'Continue to Google' })
  await expect(google).toBeDisabled() // Google stays off until the box is ticked
  await dialog.getByRole('checkbox').click()
  await expect(google).toBeEnabled()
  await dialog.getByRole('button', { name: 'Back' }).click()
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)

  // Esc closes it and gives the page its scroll back.
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden')
})

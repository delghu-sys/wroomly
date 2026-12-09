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

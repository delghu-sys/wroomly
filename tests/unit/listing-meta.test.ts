import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  listingTitle,
  listingDescription,
  termLabel,
  isIndexableListing,
  usableResidence,
  type ListingMetaInput,
} from '../../src/lib/seo/listing-meta.ts'
import { buildSitemap } from '../../src/lib/seo/sitemap-entries.ts'

const base: ListingMetaInput = {
  bedrooms: 1,
  neighborhood: 'Central Campus',
  residence_name: null,
  price_per_month: 110000,
  available_from: '2027-01-01',
  available_to: '2027-08-31',
}

test('termLabel: one year stated once, across years stated twice, missing dates give nothing', () => {
  assert.equal(termLabel('2027-01-01', '2027-08-31'), 'Jan–Aug 2027')
  assert.equal(termLabel('2026-12-19', '2027-04-30'), 'Dec 2026–Apr 2027')
  assert.equal(termLabel('2027-05-01', '2027-05-31'), 'May 2027')
  assert.equal(termLabel(null, '2027-05-31'), '')
  assert.equal(termLabel('garbage', '2027-05-31'), '')
})

test('listing titles never exceed 60 characters and never carry the brand suffix', () => {
  const cases: ListingMetaInput[] = [
    base,
    { ...base, bedrooms: 5, neighborhood: 'South University', price_per_month: 150000 },
    { ...base, bedrooms: 5, neighborhood: 'Kerrytown', price_per_month: 450000 },
    { ...base, bedrooms: 0, neighborhood: 'Downtown', price_per_month: 160000 },
    { ...base, residence_name: 'Vic Village North' },
    { ...base, residence_name: 'The Residences at a Very Long Building Name Indeed', bedrooms: 6 },
    { ...base, neighborhood: null, residence_name: null },
    { ...base, price_per_month: null, available_from: null, available_to: null },
    { ...base, bedrooms: null },
  ]
  for (const c of cases) {
    const t = listingTitle(c)
    assert.ok(t.length <= 60, `${t.length}: ${t}`)
    assert.ok(!t.includes('| Wroomly'), t)
    assert.ok(t.includes('Ann Arbor') || c.neighborhood || c.residence_name, t)
  }
})

test('the building, price and dates make same-size listings distinguishable', () => {
  const a = listingTitle({ ...base, residence_name: 'Vic Village North' })
  const b = listingTitle({ ...base, residence_name: 'Vic Village South' })
  const c = listingTitle({ ...base, residence_name: 'Vic Village North', available_from: '2026-12-19', available_to: '2027-04-30' })
  assert.match(a, /Vic Village North/)
  assert.match(a, /\$1,100\/mo/)
  assert.match(a, /Jan–Aug 2027/, 'dates are kept when a building is named')
  assert.notEqual(a, b)
  assert.notEqual(a, c)
})

test('a building already named "… Ann Arbor" does not repeat it', () => {
  const t = listingTitle({ ...base, residence_name: 'Verve Ann Arbor', available_from: null, available_to: null })
  assert.equal(t, '1-bedroom sublet at Verve Ann Arbor — $1,100/mo')
})

test('a title that is too long for the full form falls back to a shorter one, not a cut-off one', () => {
  const t = listingTitle({ ...base, bedrooms: 5, neighborhood: 'South University', price_per_month: 150000 })
  assert.ok(!t.endsWith('…'), t)
  assert.match(t, /South University — \$1,500\/mo/)
  // A short, ordinary listing keeps the full "near … Ann Arbor" wording.
  assert.equal(listingTitle(base), '1-bedroom sublet near Central Campus, Ann Arbor — $1,100/mo')
})

test('descriptions fit a results page and name the building, price and term', () => {
  const d = listingDescription({ ...base, residence_name: 'Vic Village North' })
  assert.ok(d.length <= 155, `${d.length}: ${d}`)
  assert.match(d, /Vic Village North/)
  assert.match(d, /Jan–Aug 2027/)
  assert.match(listingDescription({ ...base, available_from: null }), /flexible dates/)
  assert.ok(listingDescription({ ...base, residence_name: 'The Residences at a Very Long Building Name Indeed' }).length <= 155)
})

test('placeholder and street-address "buildings" are not used; real names are', () => {
  assert.equal(usableResidence('Other'), null)
  assert.equal(usableResidence(' none '), null)
  assert.equal(usableResidence('N/A'), null)
  assert.equal(usableResidence('1713 Broadview lane'), null)
  assert.equal(usableResidence(null), null)
  assert.equal(usableResidence('Vic Village North'), 'Vic Village North')
  const t = listingTitle({ ...base, residence_name: '1713 Broadview lane', neighborhood: 'North Campus' })
  assert.ok(!/Broadview/.test(t), t)
  assert.ok(!/\bOther\b/.test(listingTitle({ ...base, residence_name: 'Other' })))
  assert.ok(!/Broadview/.test(listingDescription({ ...base, residence_name: '1713 Broadview lane' })))
})

test('an end date before the start date gives no term, not a nonsense one', () => {
  assert.equal(termLabel('2027-12-25', '2027-07-30'), '')
  assert.equal(termLabel('2028-01-01', '2027-07-30'), '')
})

test('only student-posted listings are indexable', () => {
  assert.equal(isIndexableListing('user'), true)
  assert.equal(isIndexableListing('partner'), false)
  assert.equal(isIndexableListing('seed'), false)
  assert.equal(isIndexableListing(null), false)
  assert.equal(isIndexableListing(undefined), false)
})

test('the sitemap lists student listings and leaves out partner-imported ones', () => {
  const sm = buildSitemap({
    listings: [
      { id: 'user-1', created_at: '2026-11-01T00:00:00Z', source: 'user' },
      { id: 'partner-1', created_at: '2026-06-18T00:00:00Z', source: 'partner' },
      { id: 'unknown-1', created_at: '2026-06-18T00:00:00Z' },
    ],
    neighborhoods: [],
    buildings: [],
    guides: [],
  })
  const urls = sm.map(e => e.url)
  assert.ok(urls.includes('https://wroomly.app/listings/user-1'))
  assert.ok(!urls.includes('https://wroomly.app/listings/partner-1'))
  assert.ok(!urls.includes('https://wroomly.app/listings/unknown-1'))
  // Pages that summarise listings still carry the date of the latest change, partner or not.
  assert.ok(urls.includes('https://wroomly.app/listings'))
})

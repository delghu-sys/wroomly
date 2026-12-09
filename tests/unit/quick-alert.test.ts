import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { budgetCeilingFor, quickAlertProfile as build, quickAlertSource } from '../../src/lib/match/quick-alert.ts'

const KNOWN = new Set(['Kerrytown', 'Central Campus', 'North Campus'])
const quickAlertProfile = (ctx: Parameters<typeof build>[0]) => build(ctx, KNOWN)

describe('budgetCeilingFor', () => {
  it('adds 15% headroom and rounds up to a clean $50', () => {
    assert.equal(budgetCeilingFor(100_000), 1150) // $1,000 -> 1,150
    assert.equal(budgetCeilingFor(85_000), 1000) // $850 -> 977.5 -> 1,000
    assert.equal(budgetCeilingFor(80_000), 950) // $800 -> 920 -> 950
  })
})

describe('quickAlertSource', () => {
  it('names where the capture was shown', () => {
    assert.equal(quickAlertSource({ kind: 'listing' }), 'listing_page')
    assert.equal(quickAlertSource({ kind: 'search' }), 'search_page')
  })
})

describe('quickAlertProfile from a listing', () => {
  const p = quickAlertProfile({ kind: 'listing', neighborhood: 'Kerrytown', pricePerMonthCents: 130_000, bedrooms: 2 })

  it('keeps the neighborhood, a rent ceiling and the bedroom count', () => {
    assert.deepEqual(p.location.neighborhoods, ['Kerrytown'])
    assert.equal(p.budget.max, 1500) // 1,495 rounded up
    assert.equal(p.space.bedrooms_min, 2)
  })

  it('does not constrain the dates or the lease type', () => {
    assert.equal(p.timing.move_in, null)
    assert.equal(p.timing.lease_type, null)
    assert.equal(p.timing.flexibility, 'flexible')
  })

  it('writes a summary that says what was set', () => {
    assert.equal(p.summary, 'New sublets in Kerrytown, under $1,500/mo, 2+ bedrooms.')
  })

  it('treats a studio as a real preference, not a missing one', () => {
    assert.equal(quickAlertProfile({ kind: 'listing', bedrooms: 0 }).space.bedrooms_min, 0)
  })

  it('drops a neighborhood we do not recognise and falls back to a general alert', () => {
    const q = quickAlertProfile({ kind: 'listing', neighborhood: 'Atlantis' })
    assert.deepEqual(q.location.neighborhoods, [])
    assert.equal(q.summary, 'Every new sublet near campus.')
  })

  it('ignores a nonsense price or bedroom count', () => {
    const q = quickAlertProfile({ kind: 'listing', pricePerMonthCents: -5, bedrooms: 99 })
    assert.equal(q.budget.max, null)
    assert.equal(q.space.bedrooms_min, null)
  })
})

describe('quickAlertProfile from a search', () => {
  it('reads the filters the browse page uses', () => {
    const p = quickAlertProfile({
      kind: 'search',
      filters: {
        neighborhood: 'Central Campus',
        min_price: '600',
        max_price: '1200',
        bedrooms: '2,3',
        furnished: 'true',
        pets: 'true',
        available_from: '2027-01-01',
        sort: 'newest',
      },
    })
    assert.deepEqual(p.location.neighborhoods, ['Central Campus'])
    assert.deepEqual({ min: p.budget.min, max: p.budget.max }, { min: 600, max: 1200 })
    assert.equal(p.space.bedrooms_min, 2)
    assert.equal(p.furnished, true)
    assert.equal(p.pets_required, true)
    assert.equal(p.timing.move_in, '2027-01-01')
  })

  it('accepts a month-only start date', () => {
    assert.equal(quickAlertProfile({ kind: 'search', filters: { available_from: '2027-01' } }).timing.move_in, '2027-01-01')
  })

  it('ignores a malformed date, price or bedroom list', () => {
    const p = quickAlertProfile({
      kind: 'search',
      filters: { available_from: 'next week', max_price: 'cheap', bedrooms: 'lots' },
    })
    assert.equal(p.timing.move_in, null)
    assert.equal(p.budget.max, null)
    assert.equal(p.space.bedrooms_min, null)
  })

  it('drops an inverted price range\'s minimum instead of making an impossible search', () => {
    const p = quickAlertProfile({ kind: 'search', filters: { min_price: '2000', max_price: '1000' } })
    assert.equal(p.budget.min, null)
    assert.equal(p.budget.max, 1000)
  })

  it('with no filters at all, becomes an everything-new alert', () => {
    const p = quickAlertProfile({ kind: 'search', filters: {} })
    assert.equal(p.summary, 'Every new sublet near campus.')
    assert.equal(p.budget.max, null)
  })
})

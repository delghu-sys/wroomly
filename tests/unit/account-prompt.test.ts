import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  isFromAlertEmail,
  parseSeen,
  promptDelayMs,
  promptVariant,
  rememberListing,
  MAX_REMEMBERED,
} from '../../src/lib/match/account-prompt.ts'
import { alertConversion } from '../../src/lib/match/alert-conversion.ts'

const base = { fromAlert: true, signedIn: false, dismissedThisSession: false, listingsOpened: 1 }

describe('isFromAlertEmail', () => {
  it('recognises the marker our emails add', () => {
    assert.equal(isFromAlertEmail('?from=alert'), true)
    assert.equal(isFromAlertEmail('?x=1&from=alert'), true)
  })
  it('ignores everything else', () => {
    assert.equal(isFromAlertEmail(''), false)
    assert.equal(isFromAlertEmail('?from=google'), false)
    assert.equal(isFromAlertEmail('?ref=alert'), false)
  })
})

describe('promptVariant', () => {
  it('shows the small card on the first emailed listing', () => {
    assert.equal(promptVariant(base), 'sheet')
  })
  it('steps up to the centered prompt from the second listing on', () => {
    assert.equal(promptVariant({ ...base, listingsOpened: 2 }), 'modal')
    assert.equal(promptVariant({ ...base, listingsOpened: 7 }), 'modal')
  })
  it('never shows for visitors who did not come from an email', () => {
    assert.equal(promptVariant({ ...base, fromAlert: false, listingsOpened: 5 }), 'none')
  })
  it('never shows to someone already signed in', () => {
    assert.equal(promptVariant({ ...base, signedIn: true }), 'none')
  })
  it('stays away once dismissed in this visit', () => {
    assert.equal(promptVariant({ ...base, dismissedThisSession: true, listingsOpened: 3 }), 'none')
  })
})

describe('promptDelayMs', () => {
  it('lets them read the listing before the card appears', () => {
    assert.equal(promptDelayMs('sheet'), 6000)
    assert.equal(promptDelayMs('modal'), 1500)
    assert.equal(promptDelayMs('none'), 0)
  })
})

describe('remembering listings', () => {
  it('counts a listing once however often it is reopened', () => {
    const once = rememberListing([], 'a')
    assert.deepEqual(rememberListing(once, 'a'), ['a'])
    assert.deepEqual(rememberListing(once, 'b'), ['a', 'b'])
  })
  it('forgets the oldest past the cap', () => {
    let seen: string[] = []
    for (let i = 0; i < MAX_REMEMBERED + 5; i++) seen = rememberListing(seen, `id${i}`)
    assert.equal(seen.length, MAX_REMEMBERED)
    assert.equal(seen[0], 'id5')
  })
  it('reads storage defensively', () => {
    assert.deepEqual(parseSeen(null), [])
    assert.deepEqual(parseSeen('not json'), [])
    assert.deepEqual(parseSeen('{"a":1}'), [])
    assert.deepEqual(parseSeen('["a",3,"b"]'), ['a', 'b'])
  })
})

describe('alertConversion', () => {
  it('matches addresses ignoring case and spaces, counting each once', () => {
    const r = alertConversion(['A@x.com', ' a@X.com ', 'b@x.com', 'c@x.com'], ['a@x.com', 'c@x.com', 'z@x.com'])
    assert.deepEqual(r, { captured: 3, converted: 2, rate: 2 / 3 })
  })
  it('has no rate when nothing was captured', () => {
    assert.deepEqual(alertConversion([], ['a@x.com']), { captured: 0, converted: 0, rate: null })
  })
})

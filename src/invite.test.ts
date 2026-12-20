import { describe, expect, it } from 'vitest'
import { decideClaimGate, isValidCode, normaliseCode, placesLeft, WHATSAPP_URL } from './invite'

describe('invite code format', () => {
  it('the same code typed three ways is one code', () => {
    expect(normaliseCode('FW-AB12-CD34')).toBe('FW-AB12-CD34')
    expect(normaliseCode('fw ab12 cd34')).toBe('FW-AB12-CD34')
    expect(normaliseCode('FWAB12CD34')).toBe('FW-AB12-CD34')
    expect(isValidCode(' fw-ab12-cd34 ')).toBe(true)
    expect(isValidCode('FW-AB1-CD34')).toBe(false)
    expect(isValidCode('hello')).toBe(false)
  })
})

describe('mandatory invite gate', () => {
  const email = 'mina@gmail.com'
  it('opens for a server-verified member', () => {
    expect(decideClaimGate({ serverOk: true, claimed: true, cachedEmail: null, email })).toBe('ok')
  })
  it('stays closed for a non-member even with a stale cache', () => {
    expect(decideClaimGate({ serverOk: true, claimed: false, cachedEmail: email, email })).toBe('needed')
  })
  it('cannot be bypassed when the server cannot be asked and nothing was verified', () => {
    expect(decideClaimGate({ serverOk: false, claimed: false, cachedEmail: null, email })).toBe('unavailable')
    expect(decideClaimGate({ serverOk: false, claimed: true, cachedEmail: 'other@gmail.com', email })).toBe('unavailable')
  })
  it('keeps an already verified account open offline, only for that account', () => {
    expect(decideClaimGate({ serverOk: false, claimed: false, cachedEmail: ' MINA@gmail.com ', email })).toBe('ok')
  })
})

describe('ten places, counting down', () => {
  it('decrements on each real use and stops at zero', () => {
    expect(placesLeft(10, 0)).toBe(10)
    expect(placesLeft(10, 1)).toBe(9)
    expect(placesLeft(10, 9)).toBe(1)
    expect(placesLeft(10, 10)).toBe(0)
    expect(placesLeft(10, 11)).toBe(0)
  })
  it('points exhausted/invalid users at Mina on WhatsApp', () => {
    expect(WHATSAPP_URL).toContain('https://wa.me/201282676848')
  })
})

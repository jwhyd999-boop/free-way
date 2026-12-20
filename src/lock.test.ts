import { describe, expect, it } from 'vitest'
import { checkPin, hashPin, lockoutMs, pinMatches, validPin } from './lock'

describe('pin hashing', () => {
  it('accepts the right PIN and rejects the wrong one', async () => {
    const stored = await hashPin('4821')
    expect(await pinMatches('4821', stored)).toBe(true)
    expect(await pinMatches('4822', stored)).toBe(false)
  })

  it('uses a fresh salt every time, so the same PIN never produces the same hash', async () => {
    const a = await hashPin('1234')
    const b = await hashPin('1234')
    expect(a).not.toBe(b)
    expect(a.startsWith('pbkdf2$100000$')).toBe(true)
  })

  it('upgrades an old single-hash PIN on the first correct entry', async () => {
    const legacy = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    const wrong = await checkPin('0000', legacy)
    expect(wrong.ok).toBe(false)

    // build a real legacy hash the same way the first version did
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('freeway:4821'))
    const real = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
    const result = await checkPin('4821', real)
    expect(result.ok).toBe(true)
    expect(result.upgraded?.startsWith('pbkdf2$')).toBe(true)
    expect(await pinMatches('4821', result.upgraded)).toBe(true)
  })

  it('only accepts 4 to 6 digits', () => {
    expect(validPin('1234')).toBe(true)
    expect(validPin('123456')).toBe(true)
    expect(validPin('123')).toBe(false)
    expect(validPin('1234567')).toBe(false)
    expect(validPin('12a4')).toBe(false)
  })
})

describe('attempt throttling', () => {
  it('waits longer after each wrong try', () => {
    expect(lockoutMs(0)).toBe(0)
    expect(lockoutMs(1)).toBe(2_000)
    expect(lockoutMs(3)).toBe(8_000)
    expect(lockoutMs(50)).toBe(60_000)
  })
})

describe('malformed stored hashes', () => {
  it('fail closed instead of throwing', async () => {
    expect(await checkPin('1234', 'pbkdf2$abc$$')).toEqual({ ok: false })
    expect(await checkPin('1234', 'pbkdf2$999999999$salt$hash')).toEqual({ ok: false })
    expect(await checkPin('1234', 'pbkdf2$100000$$hash')).toEqual({ ok: false })
    expect(await checkPin('1234', '')).toEqual({ ok: false })
    expect(await checkPin('1234', undefined)).toEqual({ ok: false })
  })
})

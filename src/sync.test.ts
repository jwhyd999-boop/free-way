import { describe, expect, it } from 'vitest'
import { isValidCode, normaliseCode } from './cloud'
import {
  budgetFromRow,
  budgetRow,
  classifyPushError,
  habitFromRow,
  moneyAccountFromRow,
  moneyAccountRow,
  settingsRow,
  txnFromRow,
  txnRow
} from './sync'
import type { Settings } from './core'
import { defaultSettings } from './core'

describe('invite codes', () => {
  it('the same code typed three ways is one code', () => {
    expect(normaliseCode('FW-AB12-CD34')).toBe('FW-AB12-CD34')
    expect(normaliseCode('fw ab12 cd34')).toBe('FW-AB12-CD34')
    expect(normaliseCode('FWAB12CD34')).toBe('FW-AB12-CD34')
    expect(isValidCode(' fw-ab12-cd34 ')).toBe(true)
    expect(isValidCode('FW-AB1-CD34')).toBe(false)
    expect(isValidCode('hello')).toBe(false)
  })
})

describe('classifyPushError', () => {
  it('auth and permission failures retry, they never bury the row', () => {
    expect(classifyPushError('JWT expired')).toBe('retry')
    expect(classifyPushError('permission denied for table money_txns')).toBe('retry')
    expect(classifyPushError('new row violates row-level security policy')).toBe('retry')
  })
  it('a row the server can never accept is buried', () => {
    expect(classifyPushError('null value in column "title" violates not-null constraint')).toBe('bury')
    expect(classifyPushError('invalid input syntax for type uuid')).toBe('bury')
  })
  it('a missing parent rotates, a network error retries', () => {
    expect(classifyPushError('insert violates foreign key constraint')).toBe('rotate')
    expect(classifyPushError('Failed to fetch')).toBe('retry')
  })
})

describe('money row mapping', () => {
  it('updated_at round-trips so a pull can tell whose copy is newer', () => {
    const acc = { id: 'a', name: 'كاش', kind: 'cash' as const, start: 10, createdAt: '2026-01-01', updatedAt: '2026-02-01' }
    expect(moneyAccountRow(acc).updated_at).toBe('2026-02-01')
    expect(moneyAccountFromRow(moneyAccountRow(acc)).updatedAt).toBe('2026-02-01')

    const txn = { id: 't', accountId: 'a', kind: 'out' as const, amount: 5, category: 'أكل', at: '2026-01-01', updatedAt: '2026-02-01' }
    expect(txnFromRow(txnRow(txn)).updatedAt).toBe('2026-02-01')

    const budget = { category: 'أكل', amount: 100, updatedAt: '2026-02-01' }
    expect(budgetFromRow(budgetRow(budget))).toEqual(budget)
  })
  it('a habit keeps its server updated_at', () => {
    const h = habitFromRow({ id: 'h', title: 'مياه', created_at: '2026-01-01', updated_at: '2026-02-01' })
    expect(h.updatedAt).toBe('2026-02-01')
  })
})

describe('settingsRow', () => {
  it('the PIN never travels to the server', () => {
    const s: Settings = { ...defaultSettings, pin: 'pbkdf2$100000$salt$hash' }
    const row = settingsRow(s)
    expect(JSON.stringify(row)).not.toContain('pbkdf2')
    expect((row.extra as Record<string, unknown>).pin).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import type { Goal, MoneyAccount, Recurring, Txn } from '../../money'
import { goalProgress, movementFor, nextOccurrence, occurrence, pendingDates, stableTxnId } from './recurring'

const rule = (p: Partial<Recurring> = {}): Recurring => ({
  id: 'r1',
  accountId: 'a',
  kind: 'out',
  amount: 100,
  category: 'فواتير',
  freq: 'monthly',
  startOn: '2026-01-31',
  active: true,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...p
})

describe('occurrence', () => {
  it('keeps the day of the month it started on, clamped, without drifting', () => {
    expect([0, 1, 2, 3].map(k => occurrence('2026-01-31', 'monthly', k))).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30'
    ])
  })
  it('steps by days and by weeks', () => {
    expect(occurrence('2026-12-30', 'daily', 3)).toBe('2027-01-02')
    expect(occurrence('2026-12-30', 'weekly', 1)).toBe('2027-01-06')
  })
})

describe('pendingDates', () => {
  it('lists every date due and not written yet', () => {
    expect(pendingDates(rule({ startOn: '2026-10-15' }), '2026-12-16')).toEqual(['2026-10-15', '2026-11-15', '2026-12-15'])
    expect(pendingDates(rule({ startOn: '2026-10-15', lastOn: '2026-11-15' }), '2026-12-16')).toEqual(['2026-12-15'])
  })
  it('writes nothing twice, nothing early, nothing when paused', () => {
    expect(pendingDates(rule({ startOn: '2026-12-15', lastOn: '2026-12-15' }), '2026-12-16')).toEqual([])
    expect(pendingDates(rule({ startOn: '2026-12-17' }), '2026-12-16')).toEqual([])
    expect(pendingDates(rule({ startOn: '2026-10-15', active: false }), '2026-12-16')).toEqual([])
  })
  it('caps a very old daily rule', () => {
    expect(pendingDates(rule({ freq: 'daily', startOn: '2020-01-01' }), '2026-12-16')).toHaveLength(90)
  })
  it('finds the next one after today', () => {
    expect(nextOccurrence(rule({ startOn: '2026-10-15' }), '2026-12-16')).toBe('2027-01-15')
  })
})

describe('the movement a rule writes', () => {
  it('has the same id for the same rule and date, and a different one otherwise', async () => {
    const a = await stableTxnId('r1', '2026-12-15')
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(await stableTxnId('r1', '2026-12-15')).toBe(a)
    expect(await stableTxnId('r1', '2026-12-16')).not.toBe(a)
    expect(await stableTxnId('r2', '2026-12-15')).not.toBe(a)
  })
  it('lands on the due day, at noon, tagged', async () => {
    const t = await movementFor(rule(), '2026-12-15')
    const d = new Date(t.at)
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 15, 12])
    expect(t.tags).toEqual(['متكررة'])
    expect(t.amount).toBe(100)
  })
})

describe('goalProgress', () => {
  const acc: MoneyAccount = { id: 'a', name: 'ادخار', kind: 'bank', start: 1000, createdAt: '2026-01-01' }
  const goal: Goal = { id: 'g', name: 'لابتوب', target: 4000, accountId: 'a', createdAt: '', updatedAt: '' }
  const tx = (amount: number, kind: Txn['kind'] = 'in'): Txn => ({ id: String(amount), accountId: 'a', kind, amount, category: 'x', at: '2026-12-01T10:00:00' })

  it('is the account balance over the target', () => {
    const p = goalProgress(goal, [acc], [tx(1000)], '2026-12-16')
    expect(p).toMatchObject({ saved: 2000, left: 2000, pct: 50, reached: false })
  })
  it('never claims more than 100 percent, and says when it is reached', () => {
    expect(goalProgress(goal, [acc], [tx(5000)], '2026-12-16')).toMatchObject({ pct: 100, left: 0, reached: true })
  })
  it('does not count a negative balance as savings', () => {
    expect(goalProgress(goal, [acc], [tx(5000, 'out')], '2026-12-16').saved).toBe(0)
  })
  it('works out a monthly pace only when there is a deadline ahead', () => {
    const p = goalProgress({ ...goal, deadline: '2027-02-14' }, [acc], [], '2026-12-16')
    expect(p.daysLeft).toBe(60)
    expect(p.perMonth).toBe(1500)
    expect(goalProgress({ ...goal, deadline: '2026-12-01' }, [acc], [], '2026-12-16').perMonth).toBeUndefined()
  })
  it('shows nothing saved when the account is gone', () => {
    expect(goalProgress(goal, [], [], '2026-12-16').saved).toBe(0)
  })
})

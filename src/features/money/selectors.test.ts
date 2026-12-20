import { describe, expect, it } from 'vitest'
import type { MoneyAccount, Txn } from '../../money'
import { accountRows, budgetState, egp, lastMovements, monthCells, seriesPath, spendSeries } from './selectors'

const NOW = new Date('2026-12-16T12:00:00')

const acc = (id: string, start = 0): MoneyAccount => ({ id, name: id, kind: 'cash', start, createdAt: '' })
const txn = (p: Partial<Txn>): Txn => ({
  id: p.id ?? 'x',
  accountId: p.accountId ?? 'a1',
  kind: p.kind ?? 'out',
  amount: p.amount ?? 0,
  category: p.category ?? 'أكل',
  at: p.at ?? '2026-12-16T10:00:00',
  ...p
})

describe('egp', () => {
  it('formats with a thousands separator and no decimals on whole pounds', () => {
    expect(egp(20200)).toBe('20,200 ج.م')
    expect(egp(12.5)).toBe('12.50 ج.م')
  })
  it('a negative balance looks negative', () => {
    expect(egp(-1500)).toBe('−1,500 ج.م')
    expect(egp(0)).toBe('0 ج.م')
  })
})

describe('monthCells', () => {
  it('counts this month only, and the balance counts everything', () => {
    const accounts = [acc('a1', 1000)]
    const txns = [
      txn({ id: '1', kind: 'in', amount: 500 }),
      txn({ id: '2', kind: 'out', amount: 200 }),
      txn({ id: '3', kind: 'out', amount: 999, at: '2026-11-30T10:00:00' }),
      txn({ id: '4', kind: 'move', amount: 300 })
    ]
    const c = monthCells(accounts, txns, NOW)
    expect(c.income).toBe(500)
    expect(c.expense).toBe(200)
    expect(c.net).toBe(300)
    // the 300 transfer leaves the only account, so it lowers the total: 1000 + 500 - 200 - 999 - 300
    expect(c.balance).toBe(1)
  })
})

describe('spendSeries', () => {
  it('buckets spending per day, oldest first, and ignores income and transfers', () => {
    const txns = [
      txn({ id: '1', amount: 100, at: '2026-12-16T09:00:00' }),
      txn({ id: '2', amount: 50, at: '2026-12-16T18:00:00' }),
      txn({ id: '3', amount: 70, at: '2026-12-15T09:00:00' }),
      txn({ id: '4', kind: 'in', amount: 900, at: '2026-12-16T09:00:00' }),
      txn({ id: '5', kind: 'move', amount: 400, at: '2026-12-16T09:00:00' }),
      txn({ id: '6', amount: 30, at: '2026-11-01T09:00:00' })
    ]
    const s = spendSeries(txns, NOW, 30)
    expect(s).toHaveLength(30)
    expect(s[29]).toBe(150)
    expect(s[28]).toBe(70)
    expect(s.reduce((a, b) => a + b, 0)).toBe(220)
  })

  it('buckets by local day, not by the UTC date slice', () => {
    // 1am local today; in UTC+2 its ISO slice still says yesterday
    const early = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate(), 1, 0, 0)
    const s = spendSeries([txn({ amount: 40, at: early.toISOString() })], NOW, 30)
    expect(s[29]).toBe(40)
  })
  it('is all zero when there is nothing to show', () => {
    expect(spendSeries([], NOW, 7)).toEqual([0, 0, 0, 0, 0, 0, 0])
  })
})

describe('seriesPath', () => {
  it('draws a flat line at the floor when every value is zero', () => {
    expect(seriesPath([0, 0, 0], 100, 100)).toBe('M0.00 100.00 L50.00 100.00 L100.00 100.00')
  })

  it('puts the highest day at the top of the box', () => {
    const d = seriesPath([0, 10], 100, 100)
    expect(d).toBe('M0.00 100.00 L100.00 0.00')
  })
})

describe('budgetState', () => {
  it('compares this month against the planned total', () => {
    const b = budgetState(
      [
        { category: 'أكل', amount: 1000 },
        { category: 'مواصلات', amount: 500 }
      ],
      [txn({ amount: 600 }), txn({ id: 'y', amount: 900, at: '2026-11-02T10:00:00' })],
      NOW
    )
    expect(b.planned).toBe(1500)
    expect(b.spent).toBe(600)
    expect(b.pct).toBe(40)
  })

  it('only budgeted categories count against the budget', () => {
    const b = budgetState(
      [{ category: 'أكل', amount: 1000 }],
      [txn({ amount: 300 }), txn({ id: 'z', amount: 5000, category: 'ترفيه' })],
      NOW
    )
    expect(b.spent).toBe(300)
    expect(b.pct).toBe(30)
  })
  it('caps the bar at 100 when spending is over', () => {
    const b = budgetState([{ category: 'أكل', amount: 100 }], [txn({ amount: 400 })], NOW)
    expect(b.pct).toBe(100)
    expect(b.spent).toBe(400)
  })
})

describe('accountRows and lastMovements', () => {
  it('reads a balance per account and the newest movements first', () => {
    const accounts = [acc('a1', 100), acc('a2', 0)]
    const txns = [
      txn({ id: 'old', amount: 10, at: '2026-12-10T10:00:00' }),
      txn({ id: 'new', amount: 25, at: '2026-12-15T10:00:00', note: 'قهوة' })
    ]
    expect(accountRows(accounts, txns).map(r => r.balance)).toEqual([65, 0])
    const m = lastMovements(txns, accounts, 5)
    expect(m[0].title).toBe('قهوة')
    expect(m[0].account).toBe('a1')
  })
})

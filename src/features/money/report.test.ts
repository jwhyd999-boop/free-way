import { describe, expect, it } from 'vitest'
import type { MoneyAccount, Txn } from '../../money'
import { CSV_HEADER, inRange, reportTotals, txnsToCsv } from './report'

const acc = (id: string, name: string): MoneyAccount => ({ id, name, kind: 'cash', start: 0, createdAt: '2026-01-01' })
const tx = (p: Partial<Txn>): Txn => ({ id: 'x', accountId: 'a', kind: 'out', amount: 10, category: 'أكل', at: '2026-12-10T10:00:00', ...p })
const NOW = new Date(2026, 11, 16, 12)

describe('txnsToCsv', () => {
  it('writes a BOM, the Arabic header and one line per row', () => {
    const csv = txnsToCsv([tx({ amount: 120, note: 'غدا' })], [acc('a', 'كاش')])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    const lines = csv.slice(1).trim().split('\r\n')
    expect(lines[0]).toBe(CSV_HEADER.join(','))
    expect(lines).toHaveLength(2)
    expect(lines[1]).toBe('2026-12-10 10:00,مصروف,كاش,,120,أكل,غدا,')
  })
  it('quotes commas, quotes and newlines', () => {
    const csv = txnsToCsv([tx({ note: 'a,"b"\nc' })], [acc('a', 'كاش')])
    expect(csv).toContain('"a,""b""\nc"')
  })
  it('does not let a note run as a spreadsheet formula', () => {
    const csv = txnsToCsv([tx({ note: '=HYPERLINK("x")' })], [acc('a', 'كاش')])
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
  })
  it('names both sides of a transfer', () => {
    const csv = txnsToCsv([tx({ kind: 'move', toAccountId: 'b' })], [acc('a', 'كاش'), acc('b', 'بنك')])
    expect(csv).toContain(',تحويل,كاش,بنك,')
  })
})

describe('range and totals', () => {
  const rows = [
    tx({ id: '1', at: '2026-12-02T10:00:00' }),
    tx({ id: '2', at: '2026-10-20T10:00:00' }),
    tx({ id: '3', at: '2026-08-01T10:00:00' })
  ]
  it('keeps what falls inside the range, newest first', () => {
    expect(inRange(rows, 'month', NOW).map(t => t.id)).toEqual(['1'])
    expect(inRange(rows, 'quarter', NOW).map(t => t.id)).toEqual(['1', '2'])
    expect(inRange(rows, 'all', NOW).map(t => t.id)).toEqual(['1', '2', '3'])
  })
  it('totals leave transfers out of income and spending', () => {
    expect(
      reportTotals([tx({ kind: 'in', amount: 500 }), tx({ kind: 'out', amount: 120 }), tx({ kind: 'move', amount: 999 })])
    ).toEqual({ income: 500, expense: 120, net: 380, count: 3 })
  })
})

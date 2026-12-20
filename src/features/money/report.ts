/* ============================================================
   FREE WAY — money report
   The CSV is built from the rows the user already has, nothing
   added and nothing guessed. Excel opens it with Arabic intact
   because of the byte-order mark.
   ============================================================ */
import type { MoneyAccount, Txn } from '../../money'

export type ReportRange = 'month' | 'quarter' | 'all'

export const RANGE_LABEL: Record<ReportRange, string> = {
  month: 'الشهر ده',
  quarter: 'آخر 3 شهور',
  all: 'الكل'
}

/** Rows from the start of the range up to now, newest first. */
export function inRange(txns: Txn[], range: ReportRange, now: Date): Txn[] {
  const from =
    range === 'month'
      ? new Date(now.getFullYear(), now.getMonth(), 1).getTime()
      : range === 'quarter'
        ? new Date(now.getFullYear(), now.getMonth() - 2, 1).getTime()
        : -Infinity
  return txns.filter(t => new Date(t.at).getTime() >= from).sort((a, b) => b.at.localeCompare(a.at))
}

/** A cell that starts with = + - @ would run as a formula in a spreadsheet. */
const cell = (v: string | number | undefined): string => {
  let s = v === undefined ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const pad = (n: number) => String(n).padStart(2, '0')
const stamp = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const KIND: Record<Txn['kind'], string> = { in: 'دخل', out: 'مصروف', move: 'تحويل' }

export const CSV_HEADER = ['التاريخ', 'النوع', 'الحساب', 'إلى حساب', 'المبلغ', 'التصنيف', 'ملاحظة', 'وسوم']

export function txnsToCsv(txns: Txn[], accounts: MoneyAccount[]): string {
  const name = (id?: string) => (id ? accounts.find(a => a.id === id)?.name ?? '' : '')
  const lines = [CSV_HEADER.map(cell).join(',')]
  for (const t of txns) {
    lines.push(
      [
        stamp(t.at),
        KIND[t.kind],
        name(t.accountId),
        name(t.toAccountId),
        t.amount,
        t.category,
        t.note ?? '',
        (t.tags ?? []).join(' ')
      ]
        .map(cell)
        .join(',')
    )
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

export interface ReportTotals {
  income: number
  expense: number
  net: number
  count: number
}

/** Totals for the same rows the file holds. Transfers are not income or spending. */
export function reportTotals(txns: Txn[]): ReportTotals {
  let income = 0
  let expense = 0
  for (const t of txns) {
    if (t.kind === 'in') income += t.amount
    if (t.kind === 'out') expense += t.amount
  }
  const cents = (v: number) => Math.round(v * 100) / 100
  return { income: cents(income), expense: cents(expense), net: cents(income - expense), count: txns.length }
}

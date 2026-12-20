/* ============================================================
   FREE WAY — money selectors
   Everything the money screen shows, computed from rows that are
   already loaded. The arithmetic itself stays in src/money.ts,
   which the old tree uses too: one implementation of a balance.
   ============================================================ */
import { ymd } from '../../core'
import { balance, totalBalance, type MoneyAccount, type Txn } from '../../money'

export const ACCOUNT_KIND: Record<MoneyAccount['kind'], string> = {
  cash: 'كاش',
  bank: 'بنك',
  wallet: 'محفظة'
}

export const egp = (n: number): string => {
  const value = Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
  const body = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2
  }).format(Math.abs(value))
  // a negative balance must look negative, not like money in hand
  return `${value < 0 ? '−' : ''}${body} ج.م`
}

export interface AccountRow {
  id: string
  name: string
  kind: string
  balance: number
}

export function accountRows(accounts: MoneyAccount[], txns: Txn[]): AccountRow[] {
  return accounts.map(a => ({
    id: a.id,
    name: a.name,
    kind: ACCOUNT_KIND[a.kind],
    balance: balance(a, txns)
  }))
}

export interface MonthCells {
  balance: number
  income: number
  expense: number
  net: number
}

/** This calendar month, plus the balance of everything. */
export function monthCells(accounts: MoneyAccount[], txns: Txn[], now: Date): MonthCells {
  const y = now.getFullYear()
  const m = now.getMonth()
  let income = 0
  let expense = 0
  for (const t of txns) {
    const d = new Date(t.at)
    if (d.getFullYear() !== y || d.getMonth() !== m) continue
    if (t.kind === 'in') income += t.amount
    if (t.kind === 'out') expense += t.amount
  }
  const cents = (v: number) => Math.round(v * 100) / 100
  return { balance: totalBalance(accounts, txns), income: cents(income), expense: cents(expense), net: cents(income - expense) }
}

/** Daily spending for the last `days` days, oldest first. Transfers are not spending. */
export function spendSeries(txns: Txn[], now: Date, days = 30): number[] {
  const buckets = new Array(days).fill(0) as number[]
  const index = new Map<string, number>()
  for (let i = 0; i < days; i++) {
    const d = new Date(now)
    d.setDate(d.getDate() - (days - 1 - i))
    index.set(ymd(d), i)
  }
  for (const t of txns) {
    if (t.kind !== 'out') continue
    // local day, not the UTC slice: a 1am movement in Cairo is still today
    const i = index.get(ymd(new Date(t.at)))
    if (i === undefined) continue
    buckets[i] += t.amount
  }
  return buckets
}

/** An SVG path through the series, in a 0..100 x 0..100 box. */
export function seriesPath(series: number[], width = 100, height = 100): string {
  if (series.length === 0) return ''
  const max = Math.max(...series, 1)
  const step = series.length > 1 ? width / (series.length - 1) : width
  return series
    .map((v, i) => {
      const x = i * step
      const y = height - (v / max) * height
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`
    })
    .join(' ')
}

export function lastMovements(txns: Txn[], accounts: MoneyAccount[], limit = 6): {
  id: string
  title: string
  account: string
  amount: number
  kind: Txn['kind']
  at: string
}[] {
  const name = new Map(accounts.map(a => [a.id, a.name]))
  return [...txns]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
    .map(t => ({
      id: t.id,
      title: t.note?.trim() || t.category,
      account: name.get(t.accountId) ?? '—',
      amount: t.amount,
      kind: t.kind,
      at: t.at
    }))
}

/** What the budget bar shows: the month's spending against the sum of budgets. */
export function budgetState(budgets: { category: string; amount: number }[], txns: Txn[], now: Date): {
  planned: number
  spent: number
  pct: number
} {
  const planned = budgets.reduce((s, b) => s + b.amount, 0)
  // only the categories that have a budget count against it: spending in a
  // category nobody budgeted for must not make the bar look blown
  const budgeted = new Set(budgets.filter(b => b.amount > 0).map(b => b.category))
  const y = now.getFullYear()
  const m = now.getMonth()
  let spent = 0
  for (const t of txns) {
    if (t.kind !== 'out' || !budgeted.has(t.category)) continue
    const d = new Date(t.at)
    if (d.getFullYear() !== y || d.getMonth() !== m) continue
    spent += t.amount
  }
  spent = Math.round(spent * 100) / 100
  return { planned, spent, pct: planned > 0 ? Math.min(100, Math.round((spent / planned) * 100)) : 0 }
}

export const CATEGORIES: Record<'out' | 'in', string[]> = {
  out: ['أكل', 'مواصلات', 'بيت', 'فواتير', 'صحة', 'تعليم', 'ترفيه', 'هدايا', 'أخرى'],
  in: ['دخل', 'شغل حر', 'مكافأة', 'استرداد', 'أخرى']
}

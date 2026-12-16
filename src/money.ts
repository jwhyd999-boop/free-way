import Dexie, { type Table } from 'dexie'
import { uid } from './core'
import { pushMoneyAccount, pushTxn, pushBudget, pushDelete, pushRecurring, pushGoal } from './sync'

/* ============================== TYPES ============================== */
export type TxnKind = 'in' | 'out' | 'move'
export type AccountKind = 'cash' | 'bank' | 'wallet'
export type Period = 'day' | 'week' | 'month' | 'year'

export interface MoneyAccount {
  id: string
  name: string
  kind: AccountKind
  /** opening balance in EGP */
  start: number
  createdAt: string
}

export interface Txn {
  id: string
  accountId: string
  /** only on kind === 'move': the account the money landed in */
  toAccountId?: string
  kind: TxnKind
  amount: number
  category: string
  note?: string
  /** free-form labels, lowercased and trimmed */
  tags?: string[]
  /** ISO timestamp */
  at: string
}

/* ============================== DB ============================== */
export interface Budget { category: string; amount: number }

export type RecurFreq = 'daily' | 'weekly' | 'monthly'

/**
 * A movement that repeats. It stores only the rule and the last date it was
 * written for; the movements themselves are ordinary rows, so every balance,
 * chart and export already counts them.
 */
export interface Recurring {
  id: string
  accountId: string
  kind: 'in' | 'out'
  amount: number
  category: string
  note?: string
  freq: RecurFreq
  /** YYYY-MM-DD of the first occurrence */
  startOn: string
  /** YYYY-MM-DD of the last occurrence already written, if any */
  lastOn?: string
  active: boolean
  createdAt: string
  updatedAt: string
}

/** Money set aside for something. Progress is the real balance of the account that holds it. */
export interface Goal {
  id: string
  name: string
  target: number
  accountId: string
  /** YYYY-MM-DD, optional */
  deadline?: string
  createdAt: string
  updatedAt: string
}

class MoneyDB extends Dexie {
  accounts!: Table<MoneyAccount, string>
  txns!: Table<Txn, string>
  budgets!: Table<Budget, string>
  recurring!: Table<Recurring, string>
  goals!: Table<Goal, string>
  constructor() {
    super('freeway-money')
    this.version(1).stores({ accounts: 'id, createdAt', txns: 'id, accountId, at' })
    this.version(2).stores({ budgets: 'category' })
    this.version(3).stores({ recurring: 'id, accountId', goals: 'id, accountId' })
  }
}
export const moneyDb = new MoneyDB()

/* ============================== PURE MATH ============================== */
const cents = (n: number) => Math.round(n * 100) / 100

/** Balance of one account: opening + income - expense, and transfers in/out. */
export function balance(account: MoneyAccount, txns: Txn[]): number {
  let sum = account.start || 0
  for (const t of txns) {
    if (t.kind === 'move') {
      if (t.accountId === account.id) sum -= t.amount
      if (t.toAccountId === account.id) sum += t.amount
      continue
    }
    if (t.accountId !== account.id) continue
    sum += t.kind === 'in' ? t.amount : -t.amount
  }
  return cents(sum)
}

/** Total across every account. */
export function totalBalance(accounts: MoneyAccount[], txns: Txn[]): number {
  return cents(accounts.reduce((s, a) => s + balance(a, txns), 0))
}

/** `2026-12` key of a timestamp, in local time. */
export function monthKey(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d
  const m = `${x.getMonth() + 1}`.padStart(2, '0')
  return `${x.getFullYear()}-${m}`
}

/** Is this timestamp inside the chosen period? Week = the last 7 days. */
export function inPeriod(iso: string, p: Period, now: Date = new Date()): boolean {
  const d = new Date(iso)
  if (p === 'day') return d.toDateString() === now.toDateString()
  if (p === 'month') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
  if (p === 'year') return d.getFullYear() === now.getFullYear()
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - 6)
  return d >= start
}

export function periodTxns(txns: Txn[], p: Period): Txn[] {
  return txns.filter(t => inPeriod(t.at, p))
}

export interface MonthSummary { income: number; expense: number; net: number }

/** Income, expense and net for one month key (`YYYY-MM`). */
export function monthSummary(txns: Txn[], key: string): MonthSummary {
  return sumOf(txns.filter(t => monthKey(t.at) === key))
}

/** Income, expense and net of any set of transactions. Transfers are not income. */
export function sumOf(txns: Txn[]): MonthSummary {
  let income = 0
  let expense = 0
  for (const t of txns) {
    if (t.kind === 'in') income += t.amount
    else if (t.kind === 'out') expense += t.amount
  }
  income = cents(income)
  expense = cents(expense)
  return { income, expense, net: cents(income - expense) }
}

export interface CatRow { category: string; total: number; share: number }

/** Expense per category for a month, biggest first. `share` is 0..1. */
export function byCategory(txns: Txn[], key: string): CatRow[] {
  return catsOf(txns.filter(t => monthKey(t.at) === key))
}

/** Expense per category for any set of transactions, biggest first. */
export function catsOf(txns: Txn[]): CatRow[] {
  const map = new Map<string, number>()
  for (const t of txns) {
    if (t.kind !== 'out') continue
    map.set(t.category, cents((map.get(t.category) || 0) + t.amount))
  }
  const rows = [...map.entries()].map(([category, total]) => ({ category, total }))
  const sum = rows.reduce((s, r) => s + r.total, 0)
  return rows
    .map(r => ({ ...r, share: sum > 0 ? r.total / sum : 0 }))
    .sort((a, b) => b.total - a.total)
}

/** Arabic month name for a `YYYY-MM` key. */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  const names = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
  return `${names[(m || 1) - 1]} ${y}`
}

export const PERIOD_LABEL: Record<Period, string> = { day: 'يوم', week: 'أسبوع', month: 'شهر', year: 'سنة' }

/** 1234.5 -> "1,234.5" ; whole numbers get no decimals. */
export function money(n: number): string {
  const v = Math.abs(cents(n))
  const s = v.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
  return n < 0 ? `-${s}` : s
}

/** Amount typed by the user ("12.50", "١٢") -> number, or 0 when unusable. */
export function parseAmount(raw: string): number {
  const arabic = '٠١٢٣٤٥٦٧٨٩'
  const latin = raw.replace(/[٠-٩]/g, d => String(arabic.indexOf(d)))
  const clean = latin.replace(/[^\d.]/g, '')
  const n = Number(clean)
  return Number.isFinite(n) && n > 0 ? cents(n) : 0
}

/** Tiny +/− calculator for the keypad: "12+5-3" -> 14. Never negative. */
export function evalExpr(raw: string): number {
  if (!raw) return 0
  const arabic = '٠١٢٣٤٥٦٧٨٩'
  const clean = raw
    .replace(/[٠-٩]/g, d => String(arabic.indexOf(d)))
    .replace(/[−–—]/g, '-')
    .replace(/[^0-9+\-.]/g, '')
  const parts = clean.match(/[+-]?[0-9]*\.?[0-9]+/g)
  if (!parts) return 0
  const sum = parts.reduce((s, p) => s + (Number(p) || 0), 0)
  return cents(Math.max(0, sum))
}

/* ============================== WRITES ============================== */
export async function addAccount(name: string, kind: AccountKind = 'cash', start = 0): Promise<MoneyAccount> {
  const a: MoneyAccount = { id: uid(), name: name.trim() || 'كاش', kind, start: cents(start), createdAt: new Date().toISOString() }
  await moneyDb.accounts.add(a)
  pushMoneyAccount(a)
  return a
}

export async function addTxn(t: Omit<Txn, 'id' | 'at'> & { at?: string }): Promise<Txn> {
  const row: Txn = { ...t, id: uid(), at: t.at || new Date().toISOString(), amount: cents(t.amount) }
  await moneyDb.txns.add(row)
  pushTxn(row)
  return row
}

/** Money moved from one account to another: two sides, one row. */
export async function addMove(fromId: string, toId: string, amount: number, note?: string, at?: string): Promise<Txn> {
  const row: Txn = {
    id: uid(), accountId: fromId, toAccountId: toId, kind: 'move',
    amount: cents(amount), category: 'تحويل', note, at: at || new Date().toISOString()
  }
  await moneyDb.txns.add(row)
  pushTxn(row)
  return row
}

export async function updateTxn(row: Txn): Promise<void> {
  const next = { ...row, amount: cents(row.amount) }
  await moneyDb.txns.put(next)
  pushTxn(next)
}

/** "قهوة، شغل ,  قهوة" -> ["قهوة","شغل"] */
export function parseTags(raw: string): string[] {
  const parts = raw.split(/[,،\n]/).map(t => t.trim()).filter(Boolean)
  return [...new Set(parts)].slice(0, 6)
}

export async function renameAccount(id: string, name: string): Promise<void> {
  await moneyDb.accounts.update(id, { name: name.trim() || 'حساب' })
  const a = await moneyDb.accounts.get(id)
  if (a) pushMoneyAccount(a)
}

export async function updateAccount(
  id: string,
  patch: { name?: string; kind?: AccountKind; start?: number }
): Promise<void> {
  const next: Partial<MoneyAccount> = {}
  if (patch.name !== undefined) next.name = patch.name.trim() || 'حساب'
  if (patch.kind !== undefined) next.kind = patch.kind
  if (patch.start !== undefined) next.start = cents(patch.start)
  await moneyDb.accounts.update(id, next)
  const a = await moneyDb.accounts.get(id)
  if (a) pushMoneyAccount(a)
}

/** Puts a deleted account and its movements back, exactly as they were (the undo path). */
export async function restoreAccount(account: MoneyAccount, txns: Txn[]): Promise<void> {
  await moneyDb.accounts.put(account)
  pushMoneyAccount(account)
  if (txns.length) {
    await moneyDb.txns.bulkPut(txns)
    for (const t of txns) pushTxn(t)
  }
}

/** Deletes an account and every movement that touches it. */
export async function deleteAccount(id: string): Promise<void> {
  const all = await moneyDb.txns.toArray()
  const kill = all.filter(t => t.accountId === id || t.toAccountId === id).map(t => t.id)
  if (kill.length) await moneyDb.txns.bulkDelete(kill)
  await moneyDb.accounts.delete(id)
  kill.forEach(tid => pushDelete('money_txns', tid))
  pushDelete('money_accounts', id)
}

export async function removeTxn(id: string): Promise<void> {
  await moneyDb.txns.delete(id)
  pushDelete('money_txns', id)
}

/** How much of each budget is used, biggest pressure first. */
export function budgetRows(cats: CatRow[], budgets: Budget[]): { category: string; spent: number; amount: number; share: number }[] {
  return budgets
    .filter(b => b.amount > 0)
    .map(b => {
      const spent = cats.find(c => c.category === b.category)?.total || 0
      return { category: b.category, spent, amount: b.amount, share: Math.min(1, spent / b.amount) }
    })
    .sort((a, b) => b.share - a.share)
}

export async function setBudget(category: string, amount: number): Promise<void> {
  if (amount > 0) {
    const row: Budget = { category, amount: cents(amount) }
    await moneyDb.budgets.put(row)
    pushBudget(row)
  } else {
    await moneyDb.budgets.delete(category)
    pushDelete('money_budgets', category)
  }
}

export const EXPENSE_CATS = ['أكل', 'مواصلات', 'فواتير', 'بيت', 'صحة', 'تعليم', 'ترفيه', 'تاني']
export const INCOME_CATS = ['راتب', 'شغل حر', 'هدية', 'تحويل', 'تاني']

/* ============================== RECURRING + GOALS ============================== */
export async function saveRecurring(
  input: Omit<Recurring, 'id' | 'createdAt' | 'updatedAt' | 'lastOn' | 'active'> & { id?: string; active?: boolean }
): Promise<Recurring> {
  const now = new Date().toISOString()
  const existing = input.id ? await moneyDb.recurring.get(input.id) : undefined
  const row: Recurring = {
    ...input,
    id: existing?.id ?? input.id ?? uid(),
    amount: cents(input.amount),
    active: input.active ?? existing?.active ?? true,
    // changing the start date starts the series over; anything else keeps its place
    lastOn: existing && existing.startOn === input.startOn ? existing.lastOn : undefined,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now
  }
  await moneyDb.recurring.put(row)
  pushRecurring(row)
  return row
}

export async function removeRecurring(id: string): Promise<Recurring | undefined> {
  const row = await moneyDb.recurring.get(id)
  await moneyDb.recurring.delete(id)
  pushDelete('money_recurring', id)
  return row
}

export async function restoreRecurring(row: Recurring): Promise<void> {
  const next = { ...row, updatedAt: new Date().toISOString() }
  await moneyDb.recurring.put(next)
  pushRecurring(next)
}

export async function saveGoal(
  input: Omit<Goal, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<Goal> {
  const now = new Date().toISOString()
  const existing = input.id ? await moneyDb.goals.get(input.id) : undefined
  const row: Goal = {
    ...input,
    id: existing?.id ?? input.id ?? uid(),
    target: cents(input.target),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now
  }
  await moneyDb.goals.put(row)
  pushGoal(row)
  return row
}

export async function removeGoal(id: string): Promise<Goal | undefined> {
  const row = await moneyDb.goals.get(id)
  await moneyDb.goals.delete(id)
  pushDelete('money_goals', id)
  return row
}

export async function restoreGoal(row: Goal): Promise<void> {
  const next = { ...row, updatedAt: new Date().toISOString() }
  await moneyDb.goals.put(next)
  pushGoal(next)
}

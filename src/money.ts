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
  /** last edit, so a pull can tell whose copy is newer */
  updatedAt?: string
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
  /** last edit, so a pull can tell whose copy is newer */
  updatedAt?: string
}

/* ============================== DB ============================== */
export interface Budget { category: string; amount: number; updatedAt?: string }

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
  let sum = Number.isFinite(account.start) ? account.start : 0
  for (const t of txns) {
    if (!Number.isFinite(t.amount)) continue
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
  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  return d >= start && d < end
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
const toLatinDigits = (raw: string): string => {
  const arabic = '٠١٢٣٤٥٦٧٨٩'
  const persian = '۰۱۲۳۴۵۶۷۸۹'
  return raw
    .replace(/[٠-٩]/g, d => String(arabic.indexOf(d)))
    .replace(/[۰-۹]/g, d => String(persian.indexOf(d)))
    .replace(/٫/g, '.') // Arabic decimal separator
    .replace(/٬/g, '') // Arabic thousands separator
}

export function parseAmount(raw: string): number {
  const clean = toLatinDigits(raw).replace(/[^\d.]/g, '')
  // "12.34.56" is a typo, not a number: keep the first decimal point only
  const [whole, ...rest] = clean.split('.')
  const n = Number(rest.length ? `${whole}.${rest.join('')}` : whole)
  return Number.isFinite(n) && n > 0 ? cents(n) : 0
}

/** Like parseAmount, but a leading minus survives: an account can open in debt. */
export function parseSignedAmount(raw: string): number {
  const negative = /^\s*[-−]/.test(toLatinDigits(raw))
  const value = parseAmount(raw)
  return negative ? -value : value
}

/** Tiny +/− calculator for the keypad: "12+5-3" -> 14. Never negative. */
export function evalExpr(raw: string): number {
  if (!raw) return 0
  const clean = toLatinDigits(raw)
    .replace(/[−–—]/g, '-')
    .replace(/[^0-9+\-.]/g, '')
  // "1.2.3" typed on the keypad is one mistyped number, not 1.2 + 0.3
  let collapsed = clean
  while (/(\.[0-9]*)\./.test(collapsed)) collapsed = collapsed.replace(/(\.[0-9]*)\./g, '$1')
  const parts = collapsed.match(/[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)/g)
  if (!parts) return 0
  const sum = parts.reduce((s, p) => s + (Number(p) || 0), 0)
  return cents(Math.max(0, sum))
}

/* ============================== WRITES ============================== */
const requireAmount = (amount: number): number => {
  const value = cents(amount)
  if (!Number.isFinite(value) || value <= 0) throw new Error('المبلغ لازم يكون أكبر من صفر')
  return value
}

export async function addAccount(name: string, kind: AccountKind = 'cash', start = 0): Promise<MoneyAccount> {
  const now = new Date().toISOString()
  const a: MoneyAccount = {
    id: uid(), name: name.trim() || 'كاش', kind,
    start: Number.isFinite(start) ? cents(start) : 0, createdAt: now, updatedAt: now
  }
  await moneyDb.accounts.add(a)
  pushMoneyAccount(a)
  return a
}

export async function addTxn(t: Omit<Txn, 'id' | 'at' | 'updatedAt'> & { at?: string }): Promise<Txn> {
  if (!t.accountId) throw new Error('اختار حساب الأول')
  if (t.kind === 'move' && (!t.toAccountId || t.toAccountId === t.accountId)) {
    throw new Error('التحويل لازم يكون لحساب تاني')
  }
  const now = new Date().toISOString()
  const row: Txn = {
    ...t,
    id: uid(),
    at: t.at || now,
    amount: requireAmount(t.amount),
    category: t.category?.trim() || 'تاني',
    note: t.note?.trim() || undefined,
    tags: t.tags?.length ? parseTags(t.tags.join(',')) : undefined,
    updatedAt: now
  }
  await moneyDb.txns.add(row)
  pushTxn(row)
  return row
}

/** Money moved from one account to another: two sides, one row. */
export async function addMove(fromId: string, toId: string, amount: number, note?: string, at?: string): Promise<Txn> {
  if (!fromId || !toId) throw new Error('اختار الحسابين الأول')
  if (fromId === toId) throw new Error('التحويل لازم يكون لحساب تاني')
  const now = new Date().toISOString()
  const row: Txn = {
    id: uid(), accountId: fromId, toAccountId: toId, kind: 'move',
    amount: requireAmount(amount), category: 'تحويل', note: note?.trim() || undefined,
    at: at || now, updatedAt: now
  }
  await moneyDb.txns.add(row)
  pushTxn(row)
  return row
}

export async function updateTxn(row: Txn): Promise<void> {
  if (row.kind === 'move' && (!row.toAccountId || row.toAccountId === row.accountId)) {
    throw new Error('التحويل لازم يكون لحساب تاني')
  }
  const next = { ...row, amount: requireAmount(row.amount), updatedAt: new Date().toISOString() }
  await moneyDb.txns.put(next)
  pushTxn(next)
}

/** "قهوة، شغل ,  قهوة" -> ["قهوة","شغل"] */
export function parseTags(raw: string): string[] {
  const parts = raw.split(/[,،\n]/).map(t => t.trim()).filter(Boolean)
  return [...new Set(parts)].slice(0, 6)
}

export async function renameAccount(id: string, name: string): Promise<void> {
  await moneyDb.accounts.update(id, { name: name.trim() || 'حساب', updatedAt: new Date().toISOString() })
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
  if (patch.start !== undefined) next.start = Number.isFinite(patch.start) ? cents(patch.start) : 0
  next.updatedAt = new Date().toISOString()
  await moneyDb.accounts.update(id, next)
  const a = await moneyDb.accounts.get(id)
  if (a) pushMoneyAccount(a)
}

export interface DeletedAccount {
  txns: Txn[]
  recurring: Recurring[]
  goals: Goal[]
}

/** Puts a deleted account and everything that hung off it back (the undo path). */
export async function restoreAccount(
  account: MoneyAccount,
  txns: Txn[],
  extra: Partial<Pick<DeletedAccount, 'recurring' | 'goals'>> = {}
): Promise<void> {
  const restored = { ...account, updatedAt: new Date().toISOString() }
  await moneyDb.accounts.put(restored)
  pushMoneyAccount(restored)
  if (txns.length) {
    await moneyDb.txns.bulkPut(txns)
    for (const t of txns) pushTxn(t)
  }
  if (extra.recurring?.length) {
    await moneyDb.recurring.bulkPut(extra.recurring)
    extra.recurring.forEach(pushRecurring)
  }
  if (extra.goals?.length) {
    await moneyDb.goals.bulkPut(extra.goals)
    extra.goals.forEach(pushGoal)
  }
}

/**
 * Deletes an account and everything that touches it: movements, the recurring
 * rules that would keep writing into a missing account, and its goals.
 * Returns what was removed so the caller can offer undo.
 */
export async function deleteAccount(id: string): Promise<DeletedAccount> {
  const [all, rules, goals] = await Promise.all([
    moneyDb.txns.toArray(),
    moneyDb.recurring.where('accountId').equals(id).toArray(),
    moneyDb.goals.where('accountId').equals(id).toArray()
  ])
  const txns = all.filter(t => t.accountId === id || t.toAccountId === id)
  await moneyDb.transaction('rw', [moneyDb.accounts, moneyDb.txns, moneyDb.recurring, moneyDb.goals], async () => {
    if (txns.length) await moneyDb.txns.bulkDelete(txns.map(t => t.id))
    if (rules.length) await moneyDb.recurring.bulkDelete(rules.map(r => r.id))
    if (goals.length) await moneyDb.goals.bulkDelete(goals.map(g => g.id))
    await moneyDb.accounts.delete(id)
  })
  txns.forEach(t => pushDelete('money_txns', t.id))
  rules.forEach(r => pushDelete('money_recurring', r.id))
  goals.forEach(g => pushDelete('money_goals', g.id))
  pushDelete('money_accounts', id)
  return { txns, recurring: rules, goals }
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
  const name = category.trim()
  if (!name) return
  if (Number.isFinite(amount) && amount > 0) {
    const row: Budget = { category: name, amount: cents(amount), updatedAt: new Date().toISOString() }
    await moneyDb.budgets.put(row)
    pushBudget(row)
  } else {
    await moneyDb.budgets.delete(name)
    // budgets are keyed by (user_id, id) on the server, not by id alone:
    // two users can both have a budget called "أكل"
    pushDelete('money_budgets', name, 'user_id,id')
  }
}

export const EXPENSE_CATS = ['أكل', 'مواصلات', 'فواتير', 'بيت', 'صحة', 'تعليم', 'ترفيه', 'تاني']
export const INCOME_CATS = ['راتب', 'شغل حر', 'هدية', 'تحويل', 'تاني']

/* ============================== RECURRING + GOALS ============================== */
export async function saveRecurring(
  input: Omit<Recurring, 'id' | 'createdAt' | 'updatedAt' | 'lastOn' | 'active'> & { id?: string; active?: boolean }
): Promise<Recurring> {
  if (!input.accountId) throw new Error('اختار حساب الأول')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startOn) || Number.isNaN(Date.parse(input.startOn))) {
    throw new Error('تاريخ بداية التكرار مش مظبوط')
  }
  const now = new Date().toISOString()
  const existing = input.id ? await moneyDb.recurring.get(input.id) : undefined
  const active = input.active ?? existing?.active ?? true
  const resumed = Boolean(existing && !existing.active && active)
  const row: Recurring = {
    ...input,
    category: input.category?.trim() || 'تاني',
    note: input.note?.trim() || undefined,
    id: existing?.id ?? input.id ?? uid(),
    amount: requireAmount(input.amount),
    active,
    // changing the start date starts the series over; anything else keeps its
    // place. Resuming a paused rule does not backfill the paused months:
    // the watermark moves to today and the next due date writes normally.
    lastOn: resumed
      ? (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
      : existing && existing.startOn === input.startOn
        ? existing.lastOn
        : undefined,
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
  if (!input.accountId) throw new Error('اختار حساب الأول')
  if (!input.name?.trim()) throw new Error('اكتب اسم الهدف')
  const now = new Date().toISOString()
  const existing = input.id ? await moneyDb.goals.get(input.id) : undefined
  const row: Goal = {
    ...input,
    name: input.name.trim(),
    deadline: input.deadline && /^\d{4}-\d{2}-\d{2}$/.test(input.deadline) ? input.deadline : undefined,
    id: existing?.id ?? input.id ?? uid(),
    target: requireAmount(input.target),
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

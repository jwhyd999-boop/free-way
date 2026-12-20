/* ============================================================
   FREE WAY — recurring movements and goals, the pure part
   A rule never stores "next date". The dates of a series are
   worked out from its start, so a month that is short does not
   drag every later month with it (31 Jan, 28 Feb, 31 Mar), and
   running the engine twice writes nothing the second time.
   ============================================================ */
import type { Goal, Recurring, RecurFreq, Txn } from '../../money'
import { balance, moneyDb, type MoneyAccount } from '../../money'
import { pushRecurring, pushTxn } from '../../sync'

export const FREQ_LABEL: Record<RecurFreq, string> = {
  daily: 'كل يوم',
  weekly: 'كل أسبوع',
  monthly: 'كل شهر'
}

const pad = (n: number) => String(n).padStart(2, '0')
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parse = (day: string): Date => {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

/** The k-th date of a series (k = 0 is the start itself), as YYYY-MM-DD. */
export function occurrence(startOn: string, freq: RecurFreq, k: number): string {
  const s = parse(startOn)
  if (freq === 'daily') return key(new Date(s.getFullYear(), s.getMonth(), s.getDate() + k, 12))
  if (freq === 'weekly') return key(new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7 * k, 12))
  const y = s.getFullYear()
  const m = s.getMonth() + k
  const last = new Date(y, m + 1, 0).getDate()
  return key(new Date(y, m, Math.min(s.getDate(), last), 12))
}

/** Occurrences that are due by `today` and not written yet. Capped, so a rule left alone for years cannot flood. */
export function pendingDates(
  rule: Pick<Recurring, 'startOn' | 'freq' | 'lastOn' | 'active'>,
  today: string,
  cap = 90
): string[] {
  if (!rule.active) return []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rule.startOn)) return []
  const out: string[] = []
  for (let k = 0; k < 5000 && out.length < cap; k++) {
    const d = occurrence(rule.startOn, rule.freq, k)
    if (d > today) break
    if (!rule.lastOn || d > rule.lastOn) out.push(d)
  }
  return out
}

/** The first occurrence after today, for the list ("الجاية: 5 يناير"). */
export function nextOccurrence(rule: Pick<Recurring, 'startOn' | 'freq'>, today: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rule.startOn)) return today
  for (let k = 0; k < 5000; k++) {
    const d = occurrence(rule.startOn, rule.freq, k)
    if (d > today) return d
  }
  return rule.startOn
}

/**
 * The same series on two devices must write the same movement, or both would
 * add it. The id comes from the rule and the date: a uuid-shaped hash of both.
 */
export async function stableTxnId(ruleId: string, date: string): Promise<string> {
  const data = new TextEncoder().encode(`freeway:recurring:${ruleId}:${date}`)
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  h[6] = (h[6] & 0x0f) | 0x40
  h[8] = (h[8] & 0x3f) | 0x80
  const x = Array.from(h.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`
}

/** The movement a rule writes for one date, at noon so a time zone cannot move it to another day. */
export async function movementFor(rule: Recurring, date: string): Promise<Txn> {
  const [y, m, d] = date.split('-').map(Number)
  return {
    id: await stableTxnId(rule.id, date),
    accountId: rule.accountId,
    kind: rule.kind,
    amount: rule.amount,
    category: rule.category,
    note: rule.note,
    tags: ['متكررة'],
    at: new Date(y, m - 1, d, 12, 0, 0, 0).toISOString(),
    updatedAt: new Date().toISOString()
  }
}

export interface GoalProgress {
  saved: number
  target: number
  /** 0..100, never above 100 */
  pct: number
  left: number
  reached: boolean
  /** a monthly pace to hit the deadline, only when there is a deadline ahead and something left */
  perMonth?: number
  daysLeft?: number
}

/** Progress is the account's real balance. Nothing is entered by hand, so nothing can be made up. */
export function goalProgress(goal: Goal, accounts: MoneyAccount[], txns: Txn[], today: string): GoalProgress {
  const account = accounts.find(a => a.id === goal.accountId)
  const saved = account ? Math.max(0, balance(account, txns)) : 0
  const target = goal.target
  const left = Math.max(0, Math.round((target - saved) * 100) / 100)
  const out: GoalProgress = {
    saved,
    target,
    pct: target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0,
    left,
    reached: target > 0 && saved >= target
  }
  if (goal.deadline && left > 0 && goal.deadline > today) {
    const days = Math.round((parse(goal.deadline).getTime() - parse(today).getTime()) / 86400000)
    out.daysLeft = days
    out.perMonth = Math.ceil(left / Math.max(1, days / 30))
  }
  return out
}

/**
 * Writes every movement that has come due. Safe to run any number of times and
 * from any screen: the ids are fixed per rule and date, and the rule's own
 * `lastOn` moves in the same database transaction as the movements.
 * Returns how many movements were added.
 */
export async function runRecurring(now: Date = new Date()): Promise<number> {
  const today = key(now)
  const rules = await moneyDb.recurring.toArray()
  const accounts = new Set((await moneyDb.accounts.toArray()).map(a => a.id))
  let written = 0

  for (const listed of rules) {
    if (!listed.active || !accounts.has(listed.accountId)) continue
    if (pendingDates(listed, today).length === 0) continue

    // the ids are hashed first (that is async outside the database), then written in one transaction
    const dates = pendingDates(listed, today)
    const rows = await Promise.all(dates.map(d => movementFor(listed, d)))
    const last = dates[dates.length - 1]
    let updated: Recurring | undefined
    await moneyDb.transaction('rw', moneyDb.txns, moneyDb.recurring, async () => {
      // read the rule again inside the transaction: another screen may have just run
      const rule = await moneyDb.recurring.get(listed.id)
      if (!rule || (rule.lastOn && rule.lastOn >= last)) return
      updated = { ...rule, lastOn: last, updatedAt: now.toISOString() }
      await moneyDb.txns.bulkPut(rows)
      await moneyDb.recurring.put(updated)
    })
    if (updated) {
      rows.forEach(pushTxn)
      pushRecurring(updated)
      written += rows.length
    }
  }
  return written
}

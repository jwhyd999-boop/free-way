import { beforeEach, describe, expect, it } from 'vitest'
import {
  addAccount,
  addMove,
  addTxn,
  balance,
  deleteAccount,
  evalExpr,
  inPeriod,
  moneyDb,
  parseAmount,
  parseSignedAmount,
  restoreAccount,
  saveGoal,
  saveRecurring,
  setBudget,
  totalBalance
} from './money'

beforeEach(async () => {
  await Promise.all([
    moneyDb.accounts.clear(),
    moneyDb.txns.clear(),
    moneyDb.budgets.clear(),
    moneyDb.recurring.clear(),
    moneyDb.goals.clear()
  ])
})

describe('amount parsing', () => {
  it('reads Arabic digits and separators', () => {
    expect(parseAmount('١٢٣٤')).toBe(1234)
    expect(parseAmount('12٫50')).toBe(12.5)
    expect(parseAmount('1٬234.5')).toBe(1234.5)
    expect(parseAmount('1,234.56')).toBe(1234.56)
  })
  it('a second decimal point is a typo, not a second number', () => {
    expect(parseAmount('12.34.56')).toBe(12.35)
    expect(evalExpr('1.2.3')).toBe(1.23)
  })
  it('signed amounts keep the minus for an account that opens in debt', () => {
    expect(parseSignedAmount('-500')).toBe(-500)
    expect(parseSignedAmount('٥٠٠')).toBe(500)
    expect(parseAmount('-500')).toBe(500)
  })
  it('the keypad calculator never goes negative', () => {
    expect(evalExpr('12+5-3')).toBe(14)
    expect(evalExpr('5-10')).toBe(0)
  })
})

describe('write validation', () => {
  it('refuses zero, negative and NaN movements', async () => {
    const a = await addAccount('كاش')
    await expect(addTxn({ accountId: a.id, kind: 'out', amount: 0, category: 'أكل' })).rejects.toThrow()
    await expect(addTxn({ accountId: a.id, kind: 'out', amount: -50, category: 'أكل' })).rejects.toThrow()
    await expect(addTxn({ accountId: a.id, kind: 'out', amount: NaN, category: 'أكل' })).rejects.toThrow()
    expect(await moneyDb.txns.count()).toBe(0)
  })
  it('refuses a transfer to the same account or to nowhere', async () => {
    const a = await addAccount('كاش')
    await expect(addMove(a.id, a.id, 100)).rejects.toThrow()
    await expect(addMove(a.id, '', 100)).rejects.toThrow()
    await expect(addTxn({ accountId: '', kind: 'in', amount: 10, category: 'راتب' })).rejects.toThrow()
  })
  it('a transfer moves money between accounts and keeps the total', async () => {
    const a = await addAccount('كاش', 'cash', 1000)
    const b = await addAccount('بنك', 'bank', 0)
    await addMove(a.id, b.id, 300)
    const txns = await moneyDb.txns.toArray()
    expect(balance(a, txns)).toBe(700)
    expect(balance(b, txns)).toBe(300)
    expect(totalBalance([a, b], txns)).toBe(1000)
  })
  it('refuses a goal or recurring rule with no account or a bad date', async () => {
    await expect(saveGoal({ name: 'لابتوب', target: 100, accountId: '' })).rejects.toThrow()
    const a = await addAccount('كاش')
    await expect(
      saveRecurring({ accountId: a.id, kind: 'out', amount: 10, category: 'فواتير', freq: 'monthly', startOn: 'امبارح' })
    ).rejects.toThrow()
  })
})

describe('deleting an account', () => {
  it('takes its movements, recurring rules and goals with it, and undo restores all', async () => {
    const a = await addAccount('ادخار', 'bank', 500)
    const other = await addAccount('كاش', 'cash', 0)
    await addTxn({ accountId: a.id, kind: 'in', amount: 200, category: 'راتب' })
    await addMove(other.id, a.id, 50)
    await saveRecurring({ accountId: a.id, kind: 'out', amount: 10, category: 'فواتير', freq: 'monthly', startOn: '2026-01-01' })
    await saveGoal({ name: 'لابتوب', target: 5000, accountId: a.id })

    const removed = await deleteAccount(a.id)
    expect(removed.txns).toHaveLength(2)
    expect(removed.recurring).toHaveLength(1)
    expect(removed.goals).toHaveLength(1)
    expect(await moneyDb.accounts.count()).toBe(1)
    expect(await moneyDb.recurring.count()).toBe(0)
    expect(await moneyDb.goals.count()).toBe(0)

    await restoreAccount(a, removed.txns, removed)
    expect(await moneyDb.accounts.count()).toBe(2)
    expect(await moneyDb.txns.count()).toBe(2)
    expect(await moneyDb.recurring.count()).toBe(1)
    expect(await moneyDb.goals.count()).toBe(1)
  })
})

describe('recurring resume', () => {
  it('resuming a paused rule does not backfill the paused months', async () => {
    const a = await addAccount('كاش')
    const rule = await saveRecurring({
      accountId: a.id, kind: 'out', amount: 100, category: 'إيجار', freq: 'monthly',
      startOn: '2020-01-15', active: false
    })
    const resumed = await saveRecurring({ ...rule, active: true })
    const today = new Date()
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    expect(resumed.lastOn).toBe(key)
  })
})

describe('budgets', () => {
  it('setting zero removes the budget, a blank category writes nothing', async () => {
    await setBudget('أكل', 1000)
    expect(await moneyDb.budgets.count()).toBe(1)
    await setBudget('أكل', 0)
    expect(await moneyDb.budgets.count()).toBe(0)
    await setBudget('   ', 500)
    expect(await moneyDb.budgets.count()).toBe(0)
  })
})

describe('periods', () => {
  it('the week is the last seven days, not the future', () => {
    const now = new Date('2026-12-16T12:00:00')
    expect(inPeriod('2026-12-10T12:00:00', 'week', now)).toBe(true)
    expect(inPeriod('2026-12-09T12:00:00', 'week', now)).toBe(false)
    expect(inPeriod('2026-12-20T12:00:00', 'week', now)).toBe(false)
  })
})

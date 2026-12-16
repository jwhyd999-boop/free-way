import { expect, test, type Page } from './fixtures'

/** One cash account with 1,000, plus whatever rules the test hands in. Only the throwaway test profile is touched. */
const seed = async (page: Page, recurring: Record<string, unknown>[] = []) => {
  await page.evaluate(async rules => {
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
    for (let i = 0; i < 40; i++) {
      const db = await new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open('freeway-money')
        r.onsuccess = () => res(r.result)
        r.onerror = () => rej(r.error)
      })
      if (!db.objectStoreNames.contains('recurring')) {
        db.close()
        await sleep(100)
        continue
      }
      await new Promise<void>((res, rej) => {
        const tx = db.transaction(['accounts', 'recurring'], 'readwrite')
        tx.objectStore('accounts').put({ id: 'a1', name: 'كاش', kind: 'cash', start: 1000, createdAt: new Date().toISOString() })
        for (const r of rules) tx.objectStore('recurring').put(r)
        tx.oncomplete = () => res()
        tx.onerror = () => rej(tx.error)
      })
      db.close()
      return
    }
    throw new Error('money db never got its stores')
  }, recurring)
}

const txnCount = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(r => {
      const q = indexedDB.open('freeway-money')
      q.onsuccess = () => r(q.result)
    })
    const rows = await new Promise<{ id: string; tags?: string[]; amount: number }[]>(r => {
      const q = db.transaction('txns').objectStore('txns').getAll()
      q.onsuccess = () => r(q.result)
    })
    db.close()
    return rows
  })

const monthsAgo = (n: number) => {
  const d = new Date()
  d.setMonth(d.getMonth() - n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

test('a monthly rule that fell due writes each missed month once, and never again', async ({ page }) => {
  await page.goto('/index.html#/money')
  await seed(page, [
    {
      id: 'r1',
      accountId: 'a1',
      kind: 'out',
      amount: 100,
      category: 'فواتير',
      note: 'إنترنت',
      freq: 'monthly',
      startOn: monthsAgo(2),
      active: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ])
  await page.reload()

  await expect.poll(async () => (await txnCount(page)).length).toBe(3)
  const rows = await txnCount(page)
  expect(rows.every(r => r.tags?.includes('متكررة') && r.amount === 100)).toBe(true)
  // 1000 opening, three payments of 100
  await expect(page.locator('.fw-bal__v')).toHaveText('700 ج.م')

  await page.reload()
  await page.waitForTimeout(800)
  expect((await txnCount(page)).length).toBe(3)
  await expect(page.locator('.fw-bal__v')).toHaveText('700 ج.م')
})

test('a rule made in the sheet writes today\'s movement and shows the next date', async ({ page }) => {
  await page.goto('/index.html#/money')
  await seed(page)
  await page.reload()

  await page.getByRole('button', { name: 'ضيف' }).first().click()
  await page.getByLabel('مبلغ الحركة المتكررة').fill('250')
  await page.getByLabel('ملاحظة الحركة المتكررة').fill('إيجار')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-money-recurring-sheet.png' })
  await page.getByRole('button', { name: 'أضف الحركة المتكررة' }).click()

  await expect(page.locator('.fw-plan__row')).toContainText('إيجار')
  await expect(page.locator('.fw-plan__row')).toContainText('الجاية')
  await expect.poll(async () => (await txnCount(page)).length).toBe(1)
  await expect(page.locator('.fw-bal__v')).toHaveText('750 ج.م')
  await page.screenshot({ path: '/downloads/fw-money-recurring.png' })
})

test('a goal follows the real balance of its account', async ({ page }) => {
  await page.goto('/index.html#/money')
  await seed(page)
  await page.reload()

  await page.getByRole('button', { name: 'ضيف' }).nth(1).click()
  await page.getByLabel('اسم الهدف').fill('لابتوب')
  await page.getByLabel('المبلغ المطلوب للهدف').fill('4000')
  await page.getByRole('button', { name: 'أضف الهدف' }).click()

  const goal = page.locator('.fw-plan__goal')
  await expect(goal).toContainText('لابتوب')
  await expect(goal).toContainText('1,000 ج.م من 4,000 ج.م')
  await expect(goal).toContainText('فاضل 3,000 ج.م')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-money-goal.png' })

  await page.reload()
  await expect(page.locator('.fw-plan__goal')).toContainText('لابتوب')
})

import { expect, test, type Page } from './fixtures'

/** Seeds the money database through the same IndexedDB the app reads. */
const seedMoney = async (page: Page) => {
  await page.evaluate(async () => {
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
    const open = async (): Promise<IDBDatabase> => {
      for (let i = 0; i < 40; i++) {
        const db = await new Promise<IDBDatabase>((res, rej) => {
          const r = indexedDB.open('freeway-money')
          r.onsuccess = () => res(r.result)
          r.onerror = () => rej(r.error)
        })
        if (db.objectStoreNames.contains('accounts')) return db
        db.close()
        await sleep(100)
      }
      throw new Error('freeway-money never got its stores')
    }
    const now = new Date()
    const at = (h: number, m = 0) => {
      const d = new Date(now)
      d.setHours(h, m, 0, 0)
      return d.toISOString()
    }
    const daysAgo = (n: number) => {
      const d = new Date(now)
      d.setDate(d.getDate() - n)
      d.setHours(13, 0, 0, 0)
      return d.toISOString()
    }
    const accounts = [
      { id: 'a1', name: 'كاش', kind: 'cash', start: 1200, createdAt: at(8) },
      { id: 'a2', name: 'إنستاباي', kind: 'wallet', start: 4000, createdAt: at(8) },
      { id: 'a3', name: 'بنك CIB', kind: 'bank', start: 15000, createdAt: at(8) }
    ]
    const txns = [
      { id: 'x1', accountId: 'a1', kind: 'out', amount: 120, category: 'أكل', note: 'غدا', at: at(13, 10) },
      { id: 'x2', accountId: 'a1', kind: 'out', amount: 45, category: 'مواصلات', at: at(9, 20) },
      { id: 'x3', accountId: 'a3', kind: 'in', amount: 5000, category: 'دخل', at: at(11) },
      { id: 'x4', accountId: 'a2', kind: 'out', amount: 260, category: 'فواتير', at: daysAgo(3) },
      { id: 'x5', accountId: 'a1', kind: 'out', amount: 80, category: 'قهوة', at: daysAgo(6) }
    ]
    const budgets = [{ category: 'أكل', amount: 3000 }]

    for (let attempt = 0; attempt < 40; attempt++) {
      const db = await open()
      try {
        await new Promise<void>((res, rej) => {
          const tx = db.transaction(['accounts', 'txns', 'budgets'], 'readwrite')
          for (const a of accounts) tx.objectStore('accounts').put(a)
          for (const t of txns) tx.objectStore('txns').put(t)
          for (const b of budgets) tx.objectStore('budgets').put(b)
          tx.oncomplete = () => res()
          tx.onerror = () => rej(tx.error)
        })
        db.close()
        return
      } catch {
        db.close()
        await sleep(100)
      }
    }
    throw new Error('could not seed money')
  })
}

test('the money tab opens with no data and offers the first movement', async ({ page }) => {
  await page.goto('/index.html#/money')
  await expect(page.getByText('مفيش حركات لسه')).toBeVisible()
})

test('real rows drive the balance, the accounts, the budget and the movements', async ({ page }) => {
  await page.goto('/index.html#/money')
  await seedMoney(page)
  await page.reload()

  // 1200 + 4000 + 15000 + 5000 - 120 - 45 - 260 - 80
  await expect(page.locator('.fw-bal__v')).toHaveText('24,695 ج.م')
  await expect(page.locator('.fw-acc:not(.fw-acc--new)')).toHaveCount(3)
  await expect(page.locator('.fw-mv')).toHaveCount(5)
  await expect(page.locator('.fw-budget')).toContainText('3,000')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-money.png' })
})

test('adding an expense from the gold button moves the balance and survives a reload', async ({ page }) => {
  await page.goto('/index.html#/money')
  await seedMoney(page)
  await page.reload()
  await expect(page.locator('.fw-bal__v')).toHaveText('24,695 ج.م')

  await page.getByRole('button', { name: 'حركة جديدة' }).first().click()
  for (const k of ['1', '2', '0']) await page.getByRole('button', { name: k, exact: true }).click()
  await page.getByRole('button', { name: 'سجّل الحركة' }).click()

  await expect(page.locator('.fw-bal__v')).toHaveText('24,575 ج.م')
  await page.reload()
  await expect(page.locator('.fw-bal__v')).toHaveText('24,575 ج.م')
  await expect(page.locator('.fw-mv').first()).toContainText('120 ج.م')
})

test('the keypad adds before it saves: 50 + 25 saves 75', async ({ page }) => {
  await page.goto('/index.html#/money')
  await seedMoney(page)
  await page.reload()

  await page.getByRole('button', { name: 'حركة جديدة' }).first().click()
  await page.getByRole('button', { name: '5', exact: true }).click()
  await page.getByRole('button', { name: '0', exact: true }).click()
  await page.getByRole('button', { name: '+', exact: true }).click()
  await page.getByRole('button', { name: '2', exact: true }).click()
  await page.getByRole('button', { name: '5', exact: true }).click()
  await page.getByRole('button', { name: '=', exact: true }).click()
  await expect(page.locator('.fw-amt__v')).toHaveText('75')
  await page.getByRole('button', { name: 'سجّل الحركة' }).click()

  // the seeded movements can sit later in the day, so look for the row, not the first one
  await expect(page.locator('.fw-mv').filter({ hasText: '75 ج.م' })).toHaveCount(1)
})

test('screenshot: the add-movement sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/index.html#/money')
  await seedMoney(page)
  await page.reload()
  await page.getByRole('button', { name: 'حركة جديدة' }).first().click()
  for (const k of ['4', '5', '0']) await page.getByRole('button', { name: k, exact: true }).click()
  await page.screenshot({ path: '/downloads/fw-money-sheet.png' })
})

test('an account is added from the money tab and shows up in the picker', async ({ page }) => {
  await page.goto('/index.html#/money')
  await page.getByRole('button', { name: /حساب جديد/ }).click()
  await page.getByLabel('اسم الحساب').fill('فودافون كاش')
  await page.getByRole('button', { name: 'محفظة' }).click()
  await page.getByLabel('الرصيد الافتتاحي').fill('250')
  await page.getByRole('button', { name: 'أضف الحساب' }).click()

  await expect(page.locator('.fw-acc:not(.fw-acc--new)')).toHaveCount(1)
  await expect(page.getByText('فودافون كاش')).toBeVisible()
  await expect(page.locator('.fw-acc__v')).toHaveText('250 ج.م')

  await page.locator('.fw-head').getByRole('button', { name: 'حركة جديدة' }).click()
  await expect(page.getByLabel('الحساب')).toContainText('فودافون كاش')
})

test('an account is renamed, and a deleted one comes back with its movements', async ({ page }) => {
  await page.goto('/index.html#/money')
  await page.getByRole('button', { name: /حساب جديد/ }).click()
  await page.getByLabel('اسم الحساب').fill('أورنج كاش')
  await page.getByLabel('الرصيد الافتتاحي').fill('100')
  await page.getByRole('button', { name: 'أضف الحساب' }).click()

  await page.getByRole('button', { name: /أورنج كاش/ }).click()
  await page.getByLabel('اسم الحساب').fill('أورنج كاش - أساسي')
  await page.getByRole('button', { name: 'احفظ التعديل' }).click()
  await expect(page.getByText('أورنج كاش - أساسي')).toBeVisible()

  await page.getByRole('button', { name: /أورنج كاش - أساسي/ }).click()
  await page.getByRole('button', { name: /امسح الحساب/ }).click()
  await expect(page.locator('.fw-acc:not(.fw-acc--new)')).toHaveCount(0)
  await page.getByRole('button', { name: 'تراجع' }).click()
  await expect(page.getByText('أورنج كاش - أساسي')).toBeVisible()
})

test('the movements export as a CSV that matches the screen', async ({ page }) => {
  await page.goto('/index.html#/money')
  await seedMoney(page)
  await page.reload()

  await page.getByRole('button', { name: 'تصدير الحركات' }).click()
  await page.getByRole('button', { name: 'الكل', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('5 حركة')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-money-export.png' })

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'صدّر CSV' }).click()])
  expect(download.suggestedFilename()).toMatch(/^freeway-money-all-\d{4}-\d{2}-\d{2}\.csv$/)
  const path = await download.path()
  const text = (await import('node:fs')).readFileSync(path!, 'utf8')
  expect(text.charCodeAt(0)).toBe(0xfeff)
  expect(text.trim().split('\r\n')).toHaveLength(6)
  expect(text).toContain('كاش')
  expect(text).toContain('5000')
})

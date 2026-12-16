import { expect, test } from './fixtures'

/* Habits and focus, end to end, against the production build. */

test('habits opens empty and says what it is for', async ({ page }) => {
  await page.goto('/index.html#/habits')
  await expect(page.getByText('مفيش عادات لسه')).toBeVisible()
})

test('a habit is created, ticked for today, and survives a reload', async ({ page }) => {
  await page.goto('/index.html#/habits')
  await page.getByRole('button', { name: 'أضف أول عادة' }).click()
  await page.getByLabel('اسم العادة').fill('أشرب مياه')
  await page.getByRole('button', { name: '3 في الأسبوع' }).click()
  await page.getByRole('button', { name: 'أضف العادة' }).click()

  await expect(page.getByText('أشرب مياه')).toBeVisible()
  await expect(page.getByText('0 من 3 هذا الأسبوع')).toBeVisible()

  await page.getByRole('button', { name: 'أشرب مياه النهاردة' }).click()
  await expect(page.getByText('1 من 3 هذا الأسبوع')).toBeVisible()
  await expect(page.getByText('ستريك 1 يوم')).toBeVisible()

  await page.reload()
  await expect(page.getByText('1 من 3 هذا الأسبوع')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-habits.png' })
})

test('an older day can be ticked from the dots, and the habit can be edited', async ({ page }) => {
  await page.goto('/index.html#/habits')
  await page.getByRole('button', { name: 'أضف أول عادة' }).click()
  await page.getByLabel('اسم العادة').fill('قراية')
  await page.getByRole('button', { name: 'أضف العادة' }).click()
  await expect(page.locator('.fw-hdot')).toHaveCount(7)

  await page.locator('.fw-hdot').nth(2).click()
  await expect(page.getByText('1 من 7 هذا الأسبوع')).toBeVisible()

  await page.getByRole('button', { name: 'تعديل عادة قراية' }).click()
  await page.getByLabel('اسم العادة').fill('قراية ٢٠ صفحة')
  await page.getByRole('button', { name: 'احفظ التعديل' }).click()
  await expect(page.getByText('قراية ٢٠ صفحة')).toBeVisible()
})

test('a focus session runs, stops, and lands in today', async ({ page }) => {
  await page.goto('/index.html#/focus')
  await expect(page.getByText('ابدأ جلسة')).toBeVisible()

  await page.getByRole('button', { name: /٢٥ \/ ٥/ }).click()
  await expect(page.getByText('جلسة تركيز')).toBeVisible()
  await page.waitForTimeout(1200)
  await page.screenshot({ path: '/downloads/fw-focus-running.png' })
  await page.getByRole('button', { name: 'وقفة' }).click()
  await expect(page.getByRole('button', { name: 'كمّل' })).toBeVisible()

  // resuming must really start the clock again, not just relabel the button
  await page.getByRole('button', { name: 'كمّل' }).click()
  await expect(page.getByRole('button', { name: 'وقفة' })).toBeVisible()
  const before = await page.locator('.fw-focus__t').innerText()
  await page.waitForTimeout(2200)
  const after = await page.locator('.fw-focus__t').innerText()
  expect(after).not.toBe(before)
  await page.getByRole('button', { name: 'وقفة' }).click()

  // a paused run must survive a reload
  await page.reload()
  await expect(page.getByRole('button', { name: 'كمّل' })).toBeVisible()
  await page.screenshot({ path: '/downloads/fw-focus-paused.png' })

  // pretend the run has been going for a while, then stop it by hand
  await page.evaluate(() => {
    const raw = localStorage.getItem('freeway.focus.run')
    if (!raw) return
    const run = JSON.parse(raw)
    localStorage.setItem(
      'freeway.focus.run',
      JSON.stringify({ ...run, paused: false, total: 120_000, startedAt: Date.now() - 90_000, endsAt: Date.now() + 30_000 })
    )
  })
  await page.reload()
  await page.getByRole('button', { name: /خلاص/ }).click()

  await expect(page.locator('.fw-focus__sess')).toHaveCount(1)
  await expect(page.locator('.fw-focus__v')).toContainText('من 120 دقيقة')
})

test('the daily target can be changed and the week chart follows', async ({ page }) => {
  await page.goto('/index.html#/focus')
  await page.getByRole('button', { name: '60 د' }).click()
  await expect(page.getByText('0 من 60 دقيقة')).toBeVisible()
  await expect(page.locator('.fw-focus__day')).toHaveCount(7)
})

test('distraction-free mode covers the screen and comes back', async ({ page }) => {
  await page.goto('/index.html#/focus')
  await page.getByRole('button', { name: 'وضع بلا تشتيت' }).click()
  const zen = page.getByRole('dialog', { name: 'وضع التركيز' })
  await expect(zen).toBeVisible()
  await page.screenshot({ path: '/downloads/fw-focus-zen.png' })
  await page.getByRole('button', { name: 'اقفل وضع التركيز' }).click()
  await expect(zen).toHaveCount(0)
})

test('a habit can be scheduled for chosen weekdays, and the schedule survives a reload', async ({ page }) => {
  await page.goto('/index.html#/habits')
  await page.getByRole('button', { name: 'أضف أول عادة' }).click()
  await page.getByLabel('اسم العادة').fill('جيم')
  await page.getByRole('button', { name: 'يوم س' }).click()
  await page.getByRole('button', { name: 'يوم ن' }).click()
  await expect(page.getByText('مجدولة 2 أيام', { exact: false })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-habit-days.png' })
  await page.getByRole('button', { name: 'أضف العادة' }).click()
  await expect(page.getByText('0 من 2 هذا الأسبوع')).toBeVisible()

  await page.reload()
  await expect(page.getByText('0 من 2 هذا الأسبوع')).toBeVisible()
  const days = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(r => { const q = indexedDB.open('freeway'); q.onsuccess = () => r(q.result) })
    const rows = await new Promise<{ days?: number[] }[]>(r => { const q = db.transaction('habits').objectStore('habits').getAll(); q.onsuccess = () => r(q.result) })
    db.close()
    return rows[0]?.days
  })
  expect(days?.slice().sort()).toEqual([1, 6])
})

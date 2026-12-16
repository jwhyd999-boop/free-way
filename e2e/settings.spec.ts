import { expect, test } from './fixtures'

/** Waits until the PIN is readable from a fresh connection, i.e. really on disk. */
const pinStored = async (page: import('@playwright/test').Page) => {
  for (let i = 0; i < 20; i++) {
    const pin = await page.evaluate(
      () =>
        new Promise<string>(resolve => {
          const req = indexedDB.open('freeway')
          req.onsuccess = () => {
            const get = req.result.transaction('settings', 'readonly').objectStore('settings').get('app')
            get.onsuccess = () => resolve(String(get.result?.pin ?? ''))
          }
          req.onerror = () => resolve('')
        })
    )
    if (pin) return
    await page.waitForTimeout(100)
  }
  throw new Error('the PIN never reached the store')
}

/* Settings: the account, the PIN, and a backup that is checked before it lands. */

test('settings opens from Today and shows the account', async ({ page }) => {
  await page.goto('/index.html#/today')
  await page.getByRole('button', { name: 'الإعدادات' }).click()
  await expect(page.getByText('الإعدادات', { exact: true })).toBeVisible()
  await expect(page.getByText('e2e@gmail.com')).toBeVisible()
  await page.screenshot({ path: '/downloads/fw-settings.png' })
})

test('a PIN can be turned on here, and the app then asks for it', async ({ page }) => {
  await page.goto('/index.html#/settings')
  await page.getByRole('button', { name: 'فعّل قفل بـPIN' }).click()
  await page.getByLabel('رقم جديد').fill('4321')
  await page.getByLabel('تأكيد الرقم').fill('4321')
  await page.getByRole('button', { name: 'فعّل القفل' }).click()
  await expect(page.getByText('شغال')).toBeVisible()
  await pinStored(page)

  // setting a PIN must not lock the person who set it
  await page.goto('/index.html#/today')
  await expect(page.getByText('وقتك في إيدك')).toBeVisible()

  // but a fresh session must ask for it
  await page.reload()
  await expect(page.getByText('ادخل رقم القفل')).toBeVisible()
})

test('a backup downloads as json', async ({ page }) => {
  await page.goto('/index.html#/settings')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'نزّل نسخة احتياطية' }).click()
  ])
  expect(download.suggestedFilename()).toMatch(/^freeway-backup-\d{4}-\d{2}-\d{2}\.json$/)
})

test('a broken backup is refused with the reason, and nothing is imported', async ({ page }) => {
  await page.goto('/index.html#/settings')
  await page.getByLabel('ملف النسخة الاحتياطية').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"tasks":[{"id":"t1","title":"x","status":"nope","priority":"low"}]}')
  })
  await expect(page.locator('.fw-set__report')).toContainText('المهام')
  await expect(page.getByText(/اترجع \d+ صف/)).toHaveCount(0)
})

test('a good backup restores the rows and says how many', async ({ page }) => {
  await page.goto('/index.html#/settings')
  const good = {
    version: 2,
    tasks: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        title: 'مهمة من النسخة',
        status: 'todo',
        priority: 'medium',
        tags: [],
        subtasks: [],
        blockedBy: [],
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z'
      }
    ],
    habits: [{ id: '22222222-2222-4222-8222-222222222222', name: 'قراية', createdAt: '2026-12-01T00:00:00.000Z' }]
  }
  await page.getByLabel('ملف النسخة الاحتياطية').setInputFiles({
    name: 'good.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(good))
  })
  await expect(page.getByText('اترجع 2 صف.')).toBeVisible()

  await page.goto('/index.html#/tasks')
  await expect(page.getByText('مهمة من النسخة')).toBeVisible()
})

test('notifications can be switched on, and say plainly that the browser cannot deliver them', async ({ page }) => {
  await page.goto('/index.html#/settings')
  await expect(page.getByRole('button', { name: 'المهام' })).toBeVisible()
  await page.getByRole('button', { name: 'اقفل كل التنبيهات' }).click()
  await expect(page.getByRole('button', { name: 'شغّل التنبيهات' })).toBeVisible()
  await page.getByRole('button', { name: 'شغّل التنبيهات' }).click()
  await expect(page.getByText(/المتصفح مش بيوصل تنبيهات النظام/)).toBeVisible()
  await page.getByRole('button', { name: 'المهام' }).click()
  await expect(page.getByRole('button', { name: 'المهام' })).toHaveAttribute('aria-pressed', 'false')
})

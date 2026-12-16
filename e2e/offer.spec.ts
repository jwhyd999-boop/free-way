import { expect, test } from './fixtures'

/* The launch offer: ten places, counted by the server. */

const withSpots = (page: import('@playwright/test').Page, left: number, used: number, total = 10) =>
  page.route('**/rest/v1/rpc/invite_codes_summary', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ left, used, total }) })
  )

/** Clears the "seen" flag so the offer opens like it does on a first launch. */
const firstLaunch = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      new Promise<void>(resolve => {
        const req = indexedDB.open('freeway')
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction('settings', 'readwrite')
          tx.objectStore('settings').put({ id: 'app', offerSeen: false })
          tx.oncomplete = () => resolve()
        }
      })
  )

test('the offer opens once and reports the places the server says are left', async ({ page }) => {
  await withSpots(page, 9, 1)
  await page.goto('/index.html#/today')
  await firstLaunch(page)
  await page.reload()

  const offer = page.getByRole('dialog', { name: 'عرض الإطلاق' })
  await expect(offer).toBeVisible()
  await expect(offer.getByText('سنة كاملة مجانًا')).toBeVisible()
  await expect(offer.getByText(/فاضل\s*9\s*من\s*10\s*أماكن/)).toBeVisible()
  await expect(offer.getByRole('img')).toHaveAttribute('aria-label', '1 / 10')
  await page.screenshot({ path: '/downloads/fw-offer.png' })

  await page.getByRole('button', { name: 'تمام' }).click()
  await expect(offer).toHaveCount(0)

  // and it does not come back on the next launch
  await page.reload()
  await expect(page.getByRole('dialog', { name: 'عرض الإطلاق' })).toHaveCount(0)
})

test('all ten taken sends the person to whatsapp instead', async ({ page }) => {
  await withSpots(page, 0, 10)
  await page.goto('/index.html#/today')
  await firstLaunch(page)
  await page.reload()

  const offer = page.getByRole('dialog', { name: 'عرض الإطلاق' })
  await expect(offer.getByText('الأماكن العشرة خلصت')).toBeVisible()
  await expect(offer.getByRole('link', { name: 'كلّمنا على واتساب' })).toHaveAttribute('href', /wa\.me/)
})

test('settings can reopen the offer at any time', async ({ page }) => {
  await withSpots(page, 7, 3)
  await page.goto('/index.html#/settings')
  await page.getByRole('button', { name: 'شوف فاضل كام مكان' }).click()
  await expect(page.getByRole('dialog', { name: 'عرض الإطلاق' })).toBeVisible()
  await expect(page.getByText(/فاضل\s*7\s*من\s*10\s*أماكن/)).toBeVisible()
})

import { expect, test, type Page } from '@playwright/test'

/* The PIN gate in front of the rebuilt shell. */

/** Writes a PBKDF2 PIN straight into the app's own settings store. */
const seedPin = (page: Page, pin: string) =>
  page.evaluate(async value => {
    const enc = new TextEncoder()
    const salt = 'testsalt0123456789'
    const key = await crypto.subtle.importKey('raw', enc.encode(value), 'PBKDF2', false, ['deriveBits'])
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' },
      key,
      256
    )
    const hex = [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('')
    const hash = `pbkdf2$100000$${salt}$${hex}`

    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('freeway')
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction('settings', 'readwrite')
        const store = tx.objectStore('settings')
        const get = store.get('app')
        get.onsuccess = () => store.put({ ...(get.result ?? {}), id: 'app', pin: hash })
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      }
    })
  }, pin)

test('with no PIN the app opens straight up', async ({ page }) => {
  await page.goto('/next.html#/today')
  await expect(page.getByText('وقتك في إيدك')).toBeVisible()
})

test('a PIN in settings locks the whole shell until it is entered', async ({ page }) => {
  await page.goto('/next.html#/today')
  await seedPin(page, '1234')
  await page.reload()

  await expect(page.getByText('ادخل رقم القفل')).toBeVisible()
  await expect(page.getByText('وقتك في إيدك')).toHaveCount(0)
  await page.screenshot({ path: '/downloads/fw-lock.png' })

  for (const d of ['1', '2', '3', '4']) await page.getByRole('button', { name: d, exact: true }).click()
  await expect(page.getByText('وقتك في إيدك')).toBeVisible()
})

test('a wrong PIN says so and does not open the app', async ({ page }) => {
  await page.goto('/next.html#/today')
  await seedPin(page, '1234')
  await page.reload()

  for (const d of ['9', '9', '9', '9']) await page.getByRole('button', { name: d, exact: true }).click()
  await expect(page.getByText('الرقم مش مظبوط، جرّب تاني')).toBeVisible()
  await expect(page.getByText('وقتك في إيدك')).toHaveCount(0)

  // a failure starts the throttle, and the right PIN works once it passes
  for (const d of ['1', '2', '3', '4']) await page.getByRole('button', { name: d, exact: true }).click()
  await expect(page.getByText(/استنى \d+ ثانية/)).toBeVisible()
  await page.waitForTimeout(2300)
  for (const d of ['1', '2', '3', '4']) await page.getByRole('button', { name: d, exact: true }).click()
  await expect(page.getByText('وقتك في إيدك')).toBeVisible()
})

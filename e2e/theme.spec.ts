import { expect, test } from './fixtures'

/* The light theme: one switch, and every screen follows it. */

const setLight = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      new Promise<void>(resolve => {
        const req = indexedDB.open('freeway')
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction('settings', 'readwrite')
          const store = tx.objectStore('settings')
          const get = store.get('app')
          get.onsuccess = () => store.put({ ...(get.result ?? {}), id: 'app', theme: 'light', themeChosen: true, offerSeen: true })
          tx.oncomplete = () => resolve()
        }
      })
  )

const bg = (page: import('@playwright/test').Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor)

test('the app is dark until the light theme is chosen', async ({ page }) => {
  await page.goto('/index.html#/today')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('the switch in settings turns the app light and it stays light after a reload', async ({ page }) => {
  await page.goto('/index.html#/settings')
  await page.getByRole('button', { name: 'فاتح' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('light mode reaches the screens, not only the settings page', async ({ page }) => {
  await page.goto('/index.html#/today')
  await setLight(page)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

  const colour = await bg(page)
  const rgb = colour.match(/\d+/g)?.map(Number) ?? [0, 0, 0]
  expect(Math.min(...rgb.slice(0, 3))).toBeGreaterThan(200)

  await expect(page.getByText('وقتك في إيدك')).toBeVisible()
  await page.screenshot({ path: '/downloads/fw-today-light.png' })

  await page.goto('/index.html#/money')
  await expect(page.locator('.fw-bal__v')).toBeVisible()
  await page.screenshot({ path: '/downloads/fw-money-light.png' })

  await page.goto('/index.html#/tasks')
  await page.waitForTimeout(500)
  await page.screenshot({ path: '/downloads/fw-tasks-light.png' })
})

test('switching back to dark returns the app to graphite', async ({ page }) => {
  await page.goto('/index.html#/settings')
  await setLight(page)
  await page.reload()
  await page.getByRole('button', { name: 'غامق' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

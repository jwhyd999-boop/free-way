import { test } from '@playwright/test'

/* Screenshots for review: the same build, three states, two screen sizes. */

const openApp = async (page: import('@playwright/test').Page) => {
  await page.goto('/next.html')
  await page.getByText('وقتك في إيدك').waitFor()
}

test('empty install, 390x844', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openApp(page)
  await page.screenshot({ path: '/downloads/fw-today-empty.png' })
})

test('small phone, 360x640', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await openApp(page)
  await page.getByRole('button', { name: 'إضافة سريعة' }).click()
  await page.getByLabel('عنوان المهمة').fill('مكالمة مع المورد')
  await page.getByRole('button', { name: 'ضيف', exact: true }).click()
  await page.screenshot({ path: '/downloads/fw-today-small.png' })
})

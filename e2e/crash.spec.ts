import { expect, test } from './fixtures'

/* When something throws outside React's tree, the app says so instead of staying silent. */

test('an uncaught error shows one readable line and the app keeps running', async ({ page }) => {
  await page.goto('/index.html#/today')
  await expect(page.getByText('وقتك في إيدك')).toBeVisible()

  await page.evaluate(() => {
    window.dispatchEvent(new ErrorEvent('error', { message: 'اختبار: حاجة وقعت' }))
  })

  await expect(page.getByRole('status').filter({ hasText: 'حصل خطأ' })).toBeVisible()
  await expect(page.getByText('وقتك في إيدك')).toBeVisible()
})

test('a rejected promise is reported the same way', async ({ page }) => {
  await page.goto('/index.html#/today')
  await page.evaluate(() => {
    window.dispatchEvent(
      new PromiseRejectionEvent('unhandledrejection', {
        promise: Promise.reject(new Error('x')),
        reason: new Error('اختبار: عملية فشلت')
      })
    )
  })
  await expect(page.getByRole('status').filter({ hasText: 'حصل خطأ' })).toBeVisible()
})

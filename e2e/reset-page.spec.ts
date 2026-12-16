import { expect, test } from '@playwright/test'

/* The password-reset page must load nothing from a third party: it is the page
   that receives a new password. */

test('reset.html loads only from its own origin', async ({ page }) => {
  const external: string[] = []
  page.on('request', r => {
    const url = new URL(r.url())
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') external.push(r.url())
  })

  await page.goto('http://127.0.0.1:4174/reset.html')
  await expect(page.getByText('FREE WAY').first()).toBeVisible()
  expect(await page.evaluate(() => typeof (window as unknown as { supabase?: unknown }).supabase)).toBe('object')
  expect(external).toEqual([])
})

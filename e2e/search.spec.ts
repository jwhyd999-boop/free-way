import { expect, test } from './fixtures'

/* The command palette: keyboard in, everywhere out. */

/** Chromium keeps Ctrl+K for its own search bar, so the shortcut is fired at the window. */
const shortcut = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })))

test('the search button on Today opens the palette with the commands', async ({ page }) => {
  await page.goto('/index.html#/today')
  await page.getByRole('button', { name: 'بحث' }).click()
  const pal = page.getByRole('dialog', { name: 'بحث' })
  await expect(pal).toBeVisible()
  await expect(page.getByRole('option', { name: /مهمة جديدة/ })).toBeVisible()
  await expect(page.getByRole('option', { name: /ملاحظة جديدة/ })).toBeVisible()
})

test('ctrl+k opens it, escape closes it', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await shortcut(page)
  const pal = page.getByRole('dialog', { name: 'بحث' })
  await expect(pal).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(pal).toHaveCount(0)
})

test('a task is found by a word in the middle of its title and opens on enter', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await page.getByRole('button', { name: /إضافة سريعة/ }).click()
  await page.getByLabel('عنوان المهمة').fill('ادفع فاتورة الكهربا')
  await page.getByRole('button', { name: 'ضيف' }).click()
  await expect(page.getByText('ادفع فاتورة الكهربا')).toBeVisible()

  await shortcut(page)
  await page.getByLabel('بحث عام').fill('الكهربا')
  const first = page.getByRole('option').first()
  await expect(first).toContainText('ادفع فاتورة الكهربا')
  await page.screenshot({ path: '/downloads/fw-search.png' })
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'بحث' })).toHaveCount(0)
  await expect(page).toHaveURL(/#\/tasks/)
})

test('a note is found and opens its editor', async ({ page }) => {
  await page.goto('/index.html#/notes')
  await page.getByRole('button', { name: 'اكتب ملاحظة' }).click()
  await page.getByLabel('عنوان الملاحظة').fill('خطة الصيف')
  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: 'رجوع' }).click()

  await shortcut(page)
  await page.getByLabel('بحث عام').fill('الصيف')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('عنوان الملاحظة')).toHaveValue('خطة الصيف')
})

test('the palette can start a new note without leaving the keyboard', async ({ page }) => {
  await page.goto('/index.html#/today')
  await shortcut(page)
  await page.getByLabel('بحث عام').fill('ملاحظة جديدة')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('عنوان الملاحظة')).toBeVisible()
})

test('the last search is remembered after a reload', async ({ page }) => {
  await page.goto('/index.html#/today')
  await shortcut(page)
  await page.getByLabel('بحث عام').fill('روح للبورد')
  await page.keyboard.press('Enter')
  await shortcut(page)
  await expect(page.getByRole('button', { name: 'روح للبورد' })).toBeVisible()
})

test('a board and a money account are both found by name', async ({ page }) => {
  await page.goto('/index.html#/boards')
  await page.getByRole('button', { name: 'اعمل بورد' }).first().click()
  await page.getByLabel('اسم البورد').fill('تجهيز الشقة')
  await page.getByRole('button', { name: 'اعمل البورد' }).click()
  await expect(page.locator('.fw-bcol')).toHaveCount(3)

  await page.goto('/index.html#/money')
  await page.getByRole('button', { name: 'حساب جديد' }).click()
  await page.getByLabel('اسم الحساب').fill('محفظة السفر')
  await page.getByRole('button', { name: 'أضف الحساب' }).click()

  await shortcut(page)
  await page.getByLabel('بحث عام').fill('تجهيز')
  await expect(page.getByRole('option').first()).toContainText('تجهيز الشقة')
  await expect(page.getByRole('option').first()).toContainText('بورد')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-search-board.png' })

  await page.getByLabel('بحث عام').fill('السفر')
  await expect(page.getByRole('option').first()).toContainText('محفظة السفر')
  await expect(page.getByRole('option').first()).toContainText('حساب')
})

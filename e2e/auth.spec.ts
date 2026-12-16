import { expect, test } from '@playwright/test'

/* The account screen itself: no fixture here, so there is nobody signed in. */

test('with nobody signed in the app asks for the account, not the modules', async ({ page }) => {
  await page.goto('/index.html#/today')
  await expect(page.getByText('ادخل على حسابك')).toBeVisible()
  await expect(page.getByText('وقتك في إيدك')).toHaveCount(0)
  await page.screenshot({ path: '/downloads/fw-auth.png' })
})

test('a new account is refused without a gmail address', async ({ page }) => {
  await page.goto('/index.html#/today')
  await page.getByRole('button', { name: 'عندي كود دعوة' }).click()
  await expect(page.getByRole('heading', { name: 'حساب جديد' })).toBeVisible()

  await page.getByLabel('البريد').fill('mina@outlook.com')
  await page.getByLabel('كلمة السر').fill('12345678')
  await page.getByRole('button', { name: 'اعمل الحساب' }).click()
  await expect(page.getByText('التسجيل بجيميل بس دلوقتي.')).toBeVisible()
})

test('a new account is refused with a short password', async ({ page }) => {
  await page.goto('/index.html#/today')
  await page.getByRole('button', { name: 'عندي كود دعوة' }).click()
  await page.getByLabel('البريد').fill('mina@gmail.com')
  await page.getByLabel('كلمة السر').fill('123')
  await page.getByRole('button', { name: 'اعمل الحساب' }).click()
  await expect(page.getByText('كلمة السر لازم ٨ حروف على الأقل.')).toBeVisible()
})

test('a new account is refused without an invite code', async ({ page }) => {
  await page.goto('/index.html#/today')
  await page.getByRole('button', { name: 'عندي كود دعوة' }).click()
  await page.getByLabel('البريد').fill('mina@gmail.com')
  await page.getByLabel('كلمة السر').fill('a-good-password')
  await page.getByRole('button', { name: 'اعمل الحساب' }).click()
  await expect(page.getByText('محتاج كود الدعوة اللي وصلك.')).toBeVisible()
})

test('a bad address is refused before anything is sent', async ({ page }) => {
  await page.goto('/index.html#/today')
  await page.getByRole('button', { name: 'نسيت كلمة السر' }).click()
  await expect(page.getByText('استعادة كلمة السر')).toBeVisible()

  await page.getByLabel('البريد').fill('not-an-email')
  await page.getByRole('button', { name: 'ابعت لينك الاستعادة' }).click()
  await expect(page.getByText('اكتب بريد صح.')).toBeVisible()
  await expect(page.getByText(/بعتنالك لينك/)).toHaveCount(0)
})

test('the reset page is one link away and loads on its own origin', async ({ page }) => {
  await page.goto('/index.html#/today')
  await page.getByRole('button', { name: 'نسيت كلمة السر' }).click()
  const link = page.getByRole('link', { name: /صفحة تعيين كلمة السر/ })
  await expect(link).toHaveAttribute('href', 'reset.html')
  await link.click()
  await expect(page).toHaveURL(/reset\.html/)
})

import { expect, test } from './fixtures'

/* The knowledge module end to end, against the production build. */

test('the tab opens empty and offers the first note', async ({ page }) => {
  await page.goto('/index.html#/notes')
  await expect(page.getByText('مفيش ملاحظات لسه')).toBeVisible()
})

test('a note is written, autosaved, and is still there after a reload', async ({ page }) => {
  await page.goto('/index.html#/notes')
  await page.getByRole('button', { name: 'اكتب ملاحظة' }).click()

  await page.getByLabel('عنوان الملاحظة').fill('أفكار الفلوس')
  await page.getByLabel('وسوم الملاحظة').fill('شغل، أفكار')

  await page.locator('.tiptap').click()
  await page.keyboard.type('تقسيم الميزانية الشهرية')
  await page.keyboard.press('Enter')
  await page.keyboard.type('مراجعة المصاريف كل جمعة')

  // autosave waits 700ms after the last keystroke
  await page.waitForTimeout(1400)
  await page.reload()
  await expect(page.getByLabel('عنوان الملاحظة')).toHaveValue('أفكار الفلوس')
  await expect(page.locator('.tiptap')).toContainText('تقسيم الميزانية الشهرية')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-note-editor.png' })

  await page.getByRole('button', { name: 'رجوع' }).click()
  await expect(page.getByText('أفكار الفلوس')).toBeVisible()
  await expect(page.locator('.fw-note__tag').first()).toHaveText('شغل')
  await page.screenshot({ path: '/downloads/fw-notes.png' })
})

test('search and tags narrow the list', async ({ page }) => {
  await page.goto('/index.html#/notes')
  await page.getByRole('button', { name: 'اكتب ملاحظة' }).click()
  await page.getByLabel('عنوان الملاحظة').fill('قراية كتاب')
  await page.locator('.tiptap').click()
  await page.keyboard.type('عادات يومية')
  await page.waitForTimeout(1400)
  await page.getByRole('button', { name: 'رجوع' }).click()

  await page.getByRole('button', { name: 'ملاحظة جديدة' }).click()
  await page.getByLabel('عنوان الملاحظة').fill('خطة الشهر')
  await page.waitForTimeout(1400)
  await page.getByRole('button', { name: 'رجوع' }).click()
  await expect(page.locator('.fw-note')).toHaveCount(2)

  await page.getByLabel('بحث في الملاحظات').fill('عادات')
  await expect(page.locator('.fw-note')).toHaveCount(1)
  await expect(page.getByText('قراية كتاب')).toBeVisible()
})

test('a note can be pinned, and a deleted one can be brought back', async ({ page }) => {
  await page.goto('/index.html#/notes')
  await page.getByRole('button', { name: 'اكتب ملاحظة' }).click()
  await page.getByLabel('عنوان الملاحظة').fill('ملاحظة مؤقتة')
  await page.waitForTimeout(1400)

  await page.getByRole('button', { name: 'تثبيت الملاحظة' }).click()
  await page.getByRole('button', { name: 'احذف الملاحظة' }).click()
  await expect(page.getByText('مفيش ملاحظات لسه')).toBeVisible()

  await page.getByRole('button', { name: 'تراجع' }).click()
  // the restore is a write: wait for the row to be back before reloading
  await expect(page.getByText('ملاحظة مؤقتة')).toBeVisible()
  await page.reload()
  await expect(page.getByText('ملاحظة مؤقتة')).toBeVisible()
})

test('a [[link]] connects two notes, and the other side sees the backlink', async ({ page }) => {
  await page.goto('/index.html#/notes')
  await page.getByRole('button', { name: 'اكتب ملاحظة' }).click()
  await page.getByLabel('عنوان الملاحظة').fill('خطة الشهر')
  await page.locator('.tiptap').click()
  await page.keyboard.type('نبدأ من [[الاجتماعات]]')
  await page.waitForTimeout(1400)

  // an outgoing link that lands nowhere says so
  await expect(page.locator('.fw-links')).toContainText('بيوصل لـ')
  await expect(page.locator('.fw-links')).toContainText('مش موجودة')

  await page.getByRole('button', { name: 'رجوع' }).click()
  await page.getByRole('button', { name: 'ملاحظة جديدة' }).click()
  await page.getByLabel('عنوان الملاحظة').fill('الاجتماعات')
  await page.waitForTimeout(1400)

  await expect(page.locator('.fw-links')).toContainText('متربط من')
  await expect(page.locator('.fw-links')).toContainText('خطة الشهر')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-note-backlinks.png' })

  // tapping the backlink opens the note that points here
  await page.locator('.fw-links').getByText('خطة الشهر').click()
  await expect(page.getByLabel('عنوان الملاحظة')).toHaveValue('خطة الشهر')
  await expect(page.locator('.fw-links')).toContainText('بيوصل لـ')
  await expect(page.locator('.fw-links')).toContainText('الاجتماعات')
})

test('a folder holds notes, and a note can be moved in and out', async ({ page }) => {
  await page.goto('/index.html#/notes')

  // make a folder from the header, then name it
  await page.getByRole('button', { name: 'فولدر جديد' }).click()
  await page.getByRole('textbox', { name: 'اسم الفولدر' }).fill('شغل')
  await page.getByRole('button', { name: 'احفظ الاسم' }).click()
  await expect(page.locator('.fw-crumbs')).toContainText('شغل')

  // a note written inside the folder stays inside it
  await page.getByRole('button', { name: 'ملاحظة جديدة' }).click()
  await page.getByLabel('عنوان الملاحظة').fill('اجتماع الأسبوع')
  await page.waitForTimeout(1400)
  await page.getByRole('button', { name: 'رجوع' }).click()
  await expect(page.locator('.fw-note--folder')).toContainText('1 ملاحظة جوّه')

  // inside the folder, the note is listed; at the top level it is not
  await page.locator('.fw-note--folder').click()
  await expect(page.locator('.fw-note').filter({ hasText: 'اجتماع الأسبوع' })).toBeVisible()
  await page.screenshot({ path: '/downloads/fw-notes-folder.png' })
  await page.locator('.fw-crumbs__c').first().click()
  await expect(page.locator('.fw-note').filter({ hasText: 'اجتماع الأسبوع' })).toHaveCount(0)

  // the note's own screen moves it into the folder and back out
  await page.locator('.fw-note--folder').click()
  await page.locator('.fw-note').filter({ hasText: 'اجتماع الأسبوع' }).click()
  await expect(page.locator('.fw-editor__row').filter({ hasText: 'الفولدر' })).toContainText('شغل')
  await page.locator('.fw-editor__row').filter({ hasText: 'الفولدر' }).getByText('بدون').click()
  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: 'رجوع' }).click()
  await expect(page.locator('.fw-crumbs')).toHaveCount(0)
  await expect(page.locator('.fw-note').filter({ hasText: 'اجتماع الأسبوع' })).toBeVisible()
})

test('an edit keeps the version before it, and the old one can be brought back', async ({ page }) => {
  await page.goto('/index.html#/notes')
  await page.getByRole('button', { name: 'اكتب ملاحظة' }).click()
  await page.getByLabel('عنوان الملاحظة').fill('قايمة الشهر')
  await page.locator('.tiptap').click()
  await page.keyboard.type('الحليب والبيض')
  await page.waitForTimeout(1500)

  // the first version is on disk before the second edit starts
  await page.getByRole('button', { name: 'تاريخ الملاحظة' }).click()
  await expect(page.getByRole('dialog', { name: 'تاريخ الملاحظة' })).toBeVisible()
  const firstCount = await page.locator('.fw-rev').count()
  await page.keyboard.press('Escape')

  await page.locator('.tiptap').click()
  await page.keyboard.press('End')
  await page.keyboard.type('، وبعدين كله اتمسح')
  await page.waitForTimeout(1500)

  await page.getByRole('button', { name: 'تاريخ الملاحظة' }).click()
  await expect.poll(async () => page.locator('.fw-rev').count()).toBeGreaterThan(firstCount)
  await page.screenshot({ path: '/downloads/fw-note-history.png' })
  await page.locator('.fw-rev').first().click()

  await expect(page.locator('.tiptap')).not.toContainText('اتمسح')
  await page.waitForTimeout(400)
  await page.reload()
  await expect(page.locator('.tiptap')).toContainText('الحليب والبيض')
})

test('a file can be kept with a note, and it survives a reload', async ({ page }) => {
  await page.goto('/index.html#/notes')
  await page.getByRole('button', { name: 'اكتب ملاحظة' }).click()
  await page.getByLabel('عنوان الملاحظة').fill('أوراق الشقة')
  await page.waitForTimeout(1200)

  await page.getByLabel('اختر ملف للملاحظة').setInputFiles({
    name: 'عقد.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 test')
  })

  await expect(page.locator('.fw-file').filter({ hasText: 'عقد.pdf' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-note-files.png' })

  await page.reload()
  await expect(page.locator('.fw-file').filter({ hasText: 'عقد.pdf' })).toBeVisible()
})

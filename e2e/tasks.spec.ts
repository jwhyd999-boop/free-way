import { expect, test, type Page } from './fixtures'

const seedTasks = async (page: Page) => {
  await page.evaluate(async () => {
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

    // the app opens the database on first paint; wait until Dexie's real schema
    // is there, then retry the write in case an upgrade is still finishing
    const openWithTasks = async (): Promise<IDBDatabase> => {
      for (let i = 0; i < 40; i++) {
        const db = await new Promise<IDBDatabase>((res, rej) => {
          const r = indexedDB.open('freeway')
          r.onsuccess = () => res(r.result)
          r.onerror = () => rej(r.error)
        })
        if (db.objectStoreNames.contains('tasks')) return db
        db.close()
        await sleep(100)
      }
      throw new Error('freeway database never got its tasks store')
    }

    const day = (offset: number, h = 10) => {
      const d = new Date()
      d.setDate(d.getDate() + offset)
      d.setHours(h, 0, 0, 0)
      return d.toISOString()
    }
    const base = {
      description: '',
      status: 'todo',
      priority: 'medium',
      tags: [] as string[],
      subtasks: [] as unknown[],
      blockedBy: [] as string[],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      order: 0,
      postponeCount: 0
    }
    const rows = [
      { ...base, id: 'k1', title: 'مراجعة عرض العميل النهائي', priority: 'high', dueAt: day(0, 16) },
      { ...base, id: 'k2', title: 'تسليم تقرير المصاريف', priority: 'critical', dueAt: day(-2, 12) },
      { ...base, id: 'k3', title: 'تصميم شاشة الفلوس', dueAt: day(1, 11) },
      { ...base, id: 'k4', title: 'تحديث صفحة الأسعار', dueAt: day(4, 9) },
      { ...base, id: 'k5', title: 'تنظيم مجلد التصاميم' },
      {
        ...base,
        id: 'k6',
        title: 'قراية 20 صفحة',
        status: 'done',
        completedAt: new Date().toISOString(),
        dueAt: day(0, 9)
      }
    ]

    for (let attempt = 0; attempt < 40; attempt++) {
      const db = await openWithTasks()
      try {
        await new Promise<void>((res, rej) => {
          const tx = db.transaction('tasks', 'readwrite')
          for (const row of rows) tx.objectStore('tasks').put(row)
          tx.oncomplete = () => res()
          tx.onerror = () => rej(tx.error)
          tx.onabort = () => rej(tx.error)
        })
        db.close()
        return
      } catch {
        db.close()
        await sleep(100)
      }
    }
    throw new Error('could not seed tasks')
  })
}

test('the task tab opens empty and says so', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await expect(page.getByText('مفيش مهام').first()).toBeVisible()
})

test('real tasks group by day, and the chips filter them', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await seedTasks(page)
  await page.reload()

  await expect(page.getByText('متأخر', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('النهاردة', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('بكرة', { exact: true }).first()).toBeVisible()
  await expect(page.locator('.fw-trow')).toHaveCount(5)

  await page.getByRole('button', { name: 'مهم', exact: true }).click()
  await expect(page.locator('.fw-trow')).toHaveCount(2)

  await page.getByRole('button', { name: 'خلصوا', exact: true }).click()
  await expect(page.locator('.fw-trow')).toHaveCount(1)
  await expect(page.getByText('قراية 20 صفحة')).toBeVisible()
})

test('a task can be completed from the list and comes back', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await seedTasks(page)
  await page.reload()

  await page.getByRole('button', { name: 'خلّص تصميم شاشة الفلوس' }).click()
  await page.getByRole('button', { name: 'خلصوا', exact: true }).click()
  await expect(page.getByText('تصميم شاشة الفلوس')).toBeVisible()

  await page.getByRole('button', { name: 'إرجاع تصميم شاشة الفلوس' }).click()
  await expect(page.locator('.fw-trow')).toHaveCount(1)
})

test('editing a task persists through a reload', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await seedTasks(page)
  await page.reload()

  await page.getByText('تحديث صفحة الأسعار').click()
  const title = page.getByLabel('عنوان المهمة')
  await expect(title).toHaveValue('تحديث صفحة الأسعار')
  await title.fill('تحديث صفحة الأسعار والأرقام')
  await page.getByRole('button', { name: 'حفظ' }).click()

  await expect(page.getByText('تحديث صفحة الأسعار والأرقام')).toBeVisible()
  await page.reload()
  await expect(page.getByText('تحديث صفحة الأسعار والأرقام')).toBeVisible()
})

test('deleting a task removes it for good', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await seedTasks(page)
  await page.reload()

  await page.getByText('تنظيم مجلد التصاميم').click()
  await page.getByRole('button', { name: 'احذف' }).click()
  await expect(page.getByText('تنظيم مجلد التصاميم')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('تنظيم مجلد التصاميم')).toHaveCount(0)
})

test('screenshot: the task list on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/index.html#/tasks')
  await seedTasks(page)
  await page.reload()
  // the module is a lazy chunk: wait for the list itself, not just the shell
  await expect(page.getByText('مراجعة عرض العميل النهائي')).toBeVisible()
  await page.screenshot({ path: '/downloads/fw-tasks.png' })

  await page.getByText('مراجعة عرض العميل النهائي').click()
  await expect(page.getByLabel('عنوان المهمة')).toHaveValue('مراجعة عرض العميل النهائي')
  await page.screenshot({ path: '/downloads/fw-task-editor.png' })
})

const allTasks = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(r => {
      const q = indexedDB.open('freeway')
      q.onsuccess = () => r(q.result)
    })
    const rows = await new Promise<{ title: string; status: string; dueAt?: string; recurrence?: unknown }[]>(r => {
      const q = db.transaction('tasks').objectStore('tasks').getAll()
      q.onsuccess = () => r(q.result)
    })
    db.close()
    return rows
  })

test('finishing a weekly task adds the next one a week later, and only one', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await seedTasks(page)
  await page.reload()

  await page.locator('.fw-trow__tx').filter({ hasText: 'تصميم شاشة الفلوس' }).click()
  await page.getByRole('button', { name: 'كل أسبوع' }).click()
  await page.getByRole('button', { name: 'حفظ', exact: true }).click()
  await expect(page.getByText('كل أسبوع')).toBeVisible()

  await page.getByRole('button', { name: 'خلّص تصميم شاشة الفلوس' }).click()
  await expect.poll(async () => (await allTasks(page)).filter(t => t.title === 'تصميم شاشة الفلوس').length).toBe(2)

  const mine = (await allTasks(page)).filter(t => t.title === 'تصميم شاشة الفلوس')
  const open = mine.find(t => t.status === 'todo')!
  const done = mine.find(t => t.status === 'done')!
  expect(done.recurrence).toBeUndefined()
  expect(open.recurrence).toBeTruthy()
  const gap = (new Date(open.dueAt!).getTime() - new Date().getTime()) / 86400000
  expect(gap).toBeGreaterThan(6)
  expect(gap).toBeLessThan(8.5)

  // ticking the finished one again must not add a third
  await page.getByRole('button', { name: 'خلصوا', exact: true }).click()
  await page.getByRole('button', { name: 'إرجاع تصميم شاشة الفلوس' }).click()
  await page.getByRole('button', { name: 'الكل', exact: true }).click()
  await page.getByRole('button', { name: 'خلّص تصميم شاشة الفلوس' }).first().click()
  await page.waitForTimeout(500)
  expect((await allTasks(page)).filter(t => t.title === 'تصميم شاشة الفلوس').length).toBe(2)
})

test('several tasks can be picked, finished together, moved to tomorrow, or deleted with an undo', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await seedTasks(page)
  await page.reload()

  await page.getByRole('button', { name: 'تحديد', exact: true }).click()
  await page.getByRole('button', { name: 'حدد تحديث صفحة الأسعار' }).click()
  await page.getByRole('button', { name: 'حدد تنظيم مجلد التصاميم' }).click()
  await expect(page.getByText('2 محددة')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-tasks-bulk.png' })

  await page.getByRole('button', { name: 'لبكرة' }).click()
  await expect(page.getByRole('toolbar')).toHaveCount(0)
  const moved = (await allTasks(page)).filter(t => ['تحديث صفحة الأسعار', 'تنظيم مجلد التصاميم'].includes(t.title))
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  for (const t of moved) expect(new Date(t.dueAt!).getDate()).toBe(tomorrow.getDate())

  await page.getByRole('button', { name: 'تحديد', exact: true }).click()
  await page.getByRole('button', { name: 'حدد تحديث صفحة الأسعار' }).click()
  await page.getByRole('button', { name: 'امسح' }).click()
  await expect(page.getByText('تحديث صفحة الأسعار')).toHaveCount(0)
  await page.getByRole('button', { name: 'تراجع' }).click()
  await expect(page.getByText('تحديث صفحة الأسعار')).toBeVisible()

  await page.getByRole('button', { name: 'تحديد', exact: true }).click()
  await page.getByRole('button', { name: 'حدد تحديث صفحة الأسعار' }).click()
  await page.getByRole('button', { name: 'خلّص', exact: true }).click()
  await expect.poll(async () => (await allTasks(page)).find(t => t.title === 'تحديث صفحة الأسعار')?.status).toBe('done')
})

test('the due date is an Arabic day, month and year field, and it sticks', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await seedTasks(page)
  await page.reload()

  await page.locator('.fw-trow__tx').filter({ hasText: 'تنظيم مجلد التصاميم' }).click()
  await expect(page.locator('input[type="date"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'حدد تاريخ' }).click()
  const year = new Date().getFullYear() + 1
  await page.getByLabel('تاريخ الاستحقاق الشهر').selectOption('3')
  await page.getByLabel('تاريخ الاستحقاق اليوم').selectOption('31')
  await page.getByLabel('تاريخ الاستحقاق السنة').selectOption(String(year))
  await page.getByLabel('تاريخ الاستحقاق الشهر').selectOption('2')
  // 31 March moved to February lands on the last day of February
  const feb = new Date(year, 2, 0).getDate()
  await expect(page.getByLabel('تاريخ الاستحقاق اليوم')).toHaveValue(String(feb))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-task-date.png' })
  await page.getByRole('button', { name: 'حفظ', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(async () => (await allTasks(page)).find(t => t.title === 'تنظيم مجلد التصاميم')?.dueAt).toBeTruthy()
  await page.reload()
  const row = page.locator('.fw-trow__tx').filter({ hasText: 'تنظيم مجلد التصاميم' })
  await expect(row).toBeVisible()
  await row.click()
  await expect(page.getByLabel('تاريخ الاستحقاق السنة')).toHaveValue(String(year))
  await expect(page.getByLabel('تاريخ الاستحقاق الشهر')).toHaveValue('2')
})

test('a task can wait on another, warn before its due time, and keep a file', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await seedTasks(page)
  await page.reload()

  await page.locator('.fw-trow').filter({ hasText: 'تسليم تقرير المصاريف' }).locator('.fw-trow__tx').click()
  await page.getByRole('button', { name: 'اختار مهمة' }).click()
  await page.locator('.fw-picklist__i').filter({ hasText: 'تنظيم مجلد التصاميم' }).click()
  await page.locator('.fw-editor__row').filter({ hasText: 'تنبيه' }).getByText('قبل ساعة').click()
  await page.getByLabel('اختر ملف للمهمة').setInputFiles({
    name: 'تقرير.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 test')
  })
  await expect(page.locator('.fw-file').filter({ hasText: 'تقرير.pdf' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-task-deps.png' })
  await page.getByRole('button', { name: 'حفظ', exact: true }).click()

  const row = page.locator('.fw-trow').filter({ hasText: 'تسليم تقرير المصاريف' })
  await expect(row).toContainText('متوقف على تنظيم مجلد التصاميم')
  await expect(row).toContainText('منبّه')

  await page.getByRole('button', { name: 'خلّص تنظيم مجلد التصاميم' }).click()
  await expect(row).not.toContainText('متوقف على')

  await page.reload()
  await row.click()
  await expect(page.locator('.fw-file').filter({ hasText: 'تقرير.pdf' })).toBeVisible()
})

test('a task can be saved as a template and another task can start from it', async ({ page }) => {
  await page.goto('/index.html#/tasks')
  await seedTasks(page)
  await page.reload()

  const row = (t: string) => page.locator('.fw-trow').filter({ hasText: t }).locator('.fw-trow__tx')

  // give a task a shape worth keeping
  await row('تحديث صفحة الأسعار').click()
  await page.getByLabel('الوصف').fill('مراجعة الأسعار مع التسويق')
  await page.getByLabel('المدة بالدقايق').fill('45')
  await page.getByRole('button', { name: 'حفظ', exact: true }).click()

  await row('تحديث صفحة الأسعار').click()
  await page.getByRole('button', { name: 'قالب جديد' }).click()
  await page.getByLabel('اسم القالب').fill('تحديث صفحة')
  await page.getByRole('button', { name: 'احفظ', exact: true }).click()
  await page.getByRole('button', { name: 'حفظ', exact: true }).click()

  // another task takes the template's shape
  await row('تنظيم مجلد التصاميم').click()
  await page.locator('.fw-editor__row').filter({ hasText: 'قالب' }).getByText('تحديث صفحة').click()
  await expect(page.getByLabel('الوصف')).toHaveValue('مراجعة الأسعار مع التسويق')
  await expect(page.getByLabel('المدة بالدقايق')).toHaveValue('45')
  await page.getByRole('button', { name: 'حفظ', exact: true }).click()

  await row('تنظيم مجلد التصاميم').click()
  await expect(page.getByLabel('الوصف')).toHaveValue('مراجعة الأسعار مع التسويق')
})

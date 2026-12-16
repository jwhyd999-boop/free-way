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

import { expect, test, type Page } from './fixtures'

/* These run against the production build of index.html, on a phone viewport.
   They are the guard against "looks done but does nothing". */

const TODAY = '2026-12-15'

const seed = async (page: Page) => {
  await page.evaluate(async () => {
    const open = (name: string) =>
      new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open(name)
        r.onsuccess = () => res(r.result)
        r.onerror = () => rej(r.error)
      })
    const put = (db: IDBDatabase, store: string, rows: unknown[]) =>
      new Promise<void>((res, rej) => {
        const tx = db.transaction(store, 'readwrite')
        for (const row of rows) tx.objectStore(store).put(row)
        tx.oncomplete = () => res()
        tx.onerror = () => rej(tx.error)
      })

    const now = new Date()
    const ymd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const day = ymd(now)
    const at = (h: number, m = 0) => new Date(`${day}T00:00:00`).setHours(h, m, 0, 0)
    const iso = (ms: number) => new Date(ms).toISOString()

    const task = (o: Record<string, unknown>) => ({
      id: String(o.id),
      title: String(o.title),
      description: '',
      status: 'todo',
      priority: 'medium',
      tags: [],
      subtasks: [],
      blockedBy: [],
      createdAt: iso(at(8)),
      updatedAt: iso(at(8)),
      order: 0,
      postponeCount: 0,
      ...o
    })

    const core = await open('freeway')
    await put(core, 'tasks', [
      task({
        id: 't1',
        title: 'مراجعة عرض العميل النهائي',
        priority: 'high',
        dueAt: iso(at(16, 30)),
        estimateMin: 45,
        tags: ['شغل']
      }),
      task({
        id: 't2',
        title: 'تصميم شاشة الفلوس الجديدة',
        startAt: iso(at(10)),
        estimateMin: 120,
        tags: ['FREE WAY']
      }),
      task({ id: 't3', title: 'رد على إيميلات المستثمرين', priority: 'high', dueAt: iso(at(20)) }),
      task({
        id: 't4',
        title: 'قراية 20 صفحة',
        status: 'done',
        completedAt: iso(at(9)),
        dueAt: iso(at(9))
      })
    ])
    await put(core, 'events', [
      {
        id: 'e1',
        title: 'اجتماع الفريق الأسبوعي',
        startAt: iso(at(12, 30)),
        endAt: iso(at(13)),
        locked: false
      }
    ])
    await put(core, 'habits', [
      { id: 'h1', name: 'مياه', icon: 'droplet', targetPerWeek: 7, archived: false, createdAt: iso(at(8)) },
      { id: 'h2', name: 'قراية', icon: 'book', targetPerWeek: 5, archived: false, createdAt: iso(at(8)) },
      { id: 'h3', name: 'رياضة', icon: 'dumbbell', targetPerWeek: 4, archived: false, createdAt: iso(at(8)) }
    ])
    const logs = []
    for (let i = 0; i < 4; i++) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      logs.push({ id: `l-h1-${i}`, habitId: 'h1', date: ymd(d) })
      if (i < 3) logs.push({ id: `l-h2-${i}`, habitId: 'h2', date: ymd(d) })
    }
    await put(core, 'habitLogs', logs)
    core.close()

    const money = await open('freeway-money')
    await put(money, 'accounts', [
      { id: 'a1', name: 'كاش', kind: 'cash', start: 1200, createdAt: iso(at(8)) },
      { id: 'a2', name: 'إنستاباي', kind: 'wallet', start: 4000, createdAt: iso(at(8)) },
      { id: 'a3', name: 'بنك CIB', kind: 'bank', start: 15000, createdAt: iso(at(8)) }
    ])
    await put(money, 'txns', [
      { id: 'x1', accountId: 'a1', kind: 'out', amount: 120, category: 'أكل', at: iso(at(13, 10)) },
      { id: 'x2', accountId: 'a1', kind: 'out', amount: 45, category: 'مواصلات', at: iso(at(9, 20)) },
      { id: 'x3', accountId: 'a3', kind: 'in', amount: 5000, category: 'دخل', at: iso(at(11)) }
    ])
    money.close()
  })
}

const openApp = async (page: Page) => {
  await page.goto('/index.html')
  await expect(page.getByText('وقتك في إيدك')).toBeVisible()
}

test('an empty install says so and never shows fake data', async ({ page }) => {
  await openApp(page)
  await expect(page.getByText('مفيش مهمة مستنية')).toBeVisible()
  await expect(page.getByText('مفيش حاجة متوقّتة النهاردة')).toBeVisible()
  await expect(page.getByText('الرصيد')).toBeVisible()
})

test('a task added from the shelf lands in the hero and survives a reload', async ({ page }) => {
  await openApp(page)
  await page.getByRole('button', { name: 'إضافة سريعة' }).click()
  await page.getByLabel('عنوان المهمة').fill('تجربة المهمة الجديدة')
  await page.getByRole('button', { name: 'ضيف', exact: true }).click()

  await expect(page.locator('.fw-hero__title')).toHaveText('تجربة المهمة الجديدة')
  await expect(page.getByText('1', { exact: true }).first()).toBeVisible()

  await page.reload()
  await expect(page.locator('.fw-hero__title')).toHaveText('تجربة المهمة الجديدة')
})

test('real data drives the hero, the plan, the habits and the money card', async ({ page }) => {
  await openApp(page)
  await seed(page)
  await page.reload()

  await expect(page.locator('.fw-hero__title')).toHaveText('مراجعة عرض العميل النهائي')
  // the plan holds timed things only: the 12:30 meeting and the 10:00 task
  await expect(page.locator('.fw-plan__row')).toHaveCount(2)
  await expect(page.getByText('اجتماع الفريق الأسبوعي')).toBeVisible()
  await expect(page.locator('.fw-habit')).toHaveCount(3)
  await expect(page.locator('.fw-cash')).toContainText('25,035')

  await page.screenshot({ path: '/downloads/fw-today.png', fullPage: false })
  await page.screenshot({ path: '/downloads/fw-today-full.png', fullPage: true })
})

test('finishing the next task moves the counters', async ({ page }) => {
  await openApp(page)
  await seed(page)
  await page.reload()

  await page.getByRole('button', { name: 'خلّصتها' }).click()
  await expect(page.locator('.fw-hero__title')).not.toHaveText('مراجعة عرض العميل النهائي')
  await page.reload()
  await expect(page.locator('.fw-hero__title')).not.toHaveText('مراجعة عرض العميل النهائي')
})

test('the screen can be arranged: hide a block and move another up', async ({ page }) => {
  await page.goto('/index.html#/today')
  await seed(page)
  await page.reload()

  await expect(page.getByText('خطة النهاردة')).toBeVisible()

  await page.getByRole('button', { name: 'ظبط النهاردة' }).click()
  await expect(page.getByRole('dialog', { name: 'ظبط النهاردة' })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-today-widgets.png' })

  await page.getByRole('button', { name: 'إخفاء خطة النهاردة' }).click()
  await page.getByRole('button', { name: 'تمام' }).click()
  await expect(page.getByText('خطة النهاردة')).toHaveCount(0)

  await page.getByRole('button', { name: 'ظبط النهاردة' }).click()
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'طلّع الفلوس' }).click()
  await page.getByRole('button', { name: 'تمام' }).click()
  await expect(page.locator('.fw-widget').first()).toContainText('الرصيد')

  await page.reload()
  await expect(page.getByText('خطة النهاردة')).toHaveCount(0)
  await expect(page.locator('.fw-widget').first()).toContainText('الرصيد')
})

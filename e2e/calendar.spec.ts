import { expect, test, type Page } from '@playwright/test'

const seed = async (page: Page) => {
  await page.evaluate(async () => {
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
    const open = async (): Promise<IDBDatabase> => {
      for (let i = 0; i < 40; i++) {
        const db = await new Promise<IDBDatabase>((res, rej) => {
          const r = indexedDB.open('freeway')
          r.onsuccess = () => res(r.result)
          r.onerror = () => rej(r.error)
        })
        if (db.objectStoreNames.contains('events')) return db
        db.close()
        await sleep(100)
      }
      throw new Error('freeway never got its stores')
    }
    const now = new Date()
    const at = (h: number, m = 0) => {
      const d = new Date(now)
      d.setHours(h, m, 0, 0)
      return d.toISOString()
    }
    const events = [
      { id: 'e1', title: 'اجتماع الفريق', startAt: at(12, 30), endAt: at(13, 0), locked: false },
      { id: 'e2', title: 'مراجعة التصميم', startAt: at(17, 0), endAt: at(18, 0), locked: false }
    ]
    const tasks = [
      {
        id: 'k1',
        title: 'تسليم التقرير',
        description: '',
        status: 'todo',
        priority: 'high',
        tags: [],
        subtasks: [],
        blockedBy: [],
        createdAt: at(8),
        updatedAt: at(8),
        order: 0,
        postponeCount: 0,
        dueAt: at(23, 59)
      }
    ]
    for (let attempt = 0; attempt < 40; attempt++) {
      const db = await open()
      try {
        await new Promise<void>((res, rej) => {
          const tx = db.transaction(['events', 'tasks'], 'readwrite')
          for (const e of events) tx.objectStore('events').put(e)
          for (const t of tasks) tx.objectStore('tasks').put(t)
          tx.oncomplete = () => res()
          tx.onerror = () => rej(tx.error)
        })
        db.close()
        return
      } catch {
        db.close()
        await sleep(100)
      }
    }
  })
}

test('the calendar opens on today and says the day is empty', async ({ page }) => {
  await page.goto('/next.html#/calendar')
  await expect(page.getByText('اليوم فاضي')).toBeVisible()
  await expect(page.locator('.fw-cal__row')).toHaveCount(5)
})

test('real events and tasks fill the day, and the grid marks busy days', async ({ page }) => {
  await page.goto('/next.html#/calendar')
  await seed(page)
  await page.reload()

  await expect(page.locator('.fw-cal__item')).toHaveCount(3)
  await expect(page.getByText('اجتماع الفريق')).toBeVisible()
  await expect(page.getByText('تسليم التقرير')).toBeVisible()
  await expect(page.locator('.fw-cal__dot').first()).toBeVisible()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-calendar.png' })
})

test('an event added from the sheet lands on the day and survives a reload', async ({ page }) => {
  await page.goto('/next.html#/calendar')
  await seed(page)
  await page.reload()

  await page.getByRole('button', { name: 'موعد جديد' }).first().click()
  await page.getByLabel('اسم الموعد').fill('مكالمة مع المورد')
  await page.getByRole('button', { name: 'حفظ الموعد' }).click()

  await expect(page.getByText('مكالمة مع المورد')).toBeVisible()
  await page.reload()
  await expect(page.getByText('مكالمة مع المورد')).toBeVisible()
})

test('an event can be deleted and stays deleted', async ({ page }) => {
  await page.goto('/next.html#/calendar')
  await seed(page)
  await page.reload()

  await page.getByRole('button', { name: 'احذف مراجعة التصميم' }).click()
  await expect(page.getByText('مراجعة التصميم')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('مراجعة التصميم')).toHaveCount(0)
})

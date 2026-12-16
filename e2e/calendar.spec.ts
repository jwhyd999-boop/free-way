import { expect, test, type Page } from './fixtures'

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
  await page.goto('/index.html#/calendar')
  await expect(page.getByText('اليوم فاضي')).toBeVisible()
  await expect(page.locator('.fw-cal__row')).toHaveCount(5)
})

test('real events and tasks fill the day, and the grid marks busy days', async ({ page }) => {
  await page.goto('/index.html#/calendar')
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
  await page.goto('/index.html#/calendar')
  await seed(page)
  await page.reload()

  await page.getByRole('button', { name: 'موعد جديد' }).first().click()
  await page.getByLabel('اسم الموعد').fill('مكالمة مع المورد')
  await page.getByRole('button', { name: 'حفظ الموعد' }).click()

  await expect(page.getByText('مكالمة مع المورد')).toBeVisible()
  await page.reload()
  await expect(page.getByText('مكالمة مع المورد')).toBeVisible()
})

const swipeAway = async (page: Page, text: string) => {
  const row = page.locator('.fw-swipe').filter({ hasText: text }).first()
  const box = (await row.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - 140, y, { steps: 10 })
  await page.mouse.up()
}

test('an event is deleted by swiping it away, and the delete survives a reload', async ({ page }) => {
  await page.goto('/index.html#/calendar')
  await seed(page)
  await page.reload()

  // no delete button sits in the open on a row
  await expect(page.getByRole('button', { name: 'احذف مراجعة التصميم' })).toHaveCount(0)

  await swipeAway(page, 'مراجعة التصميم')
  await expect(page.getByText('مراجعة التصميم')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('مراجعة التصميم')).toHaveCount(0)
})

test('an accidental swipe can be undone from the toast', async ({ page }) => {
  await page.goto('/index.html#/calendar')
  await seed(page)
  await page.reload()

  await swipeAway(page, 'اجتماع الفريق')
  await expect(page.getByText('اجتماع الفريق')).toHaveCount(0)
  await page.getByRole('button', { name: 'تراجع' }).click()
  await expect(page.getByText('اجتماع الفريق')).toBeVisible()
  await page.reload()
  await expect(page.getByText('اجتماع الفريق')).toBeVisible()
})

test('the week view shows seven days and the same day list', async ({ page }) => {
  await page.goto('/index.html#/calendar')
  await seed(page)
  await page.reload()

  await page.getByRole('button', { name: 'أسبوع', exact: true }).click()
  await expect(page.locator('.fw-cal__row .fw-cal__day')).toHaveCount(7)
  // the same event sits in the grid and in the day list under it
  await expect(page.locator('.fw-wk__ev').filter({ hasText: 'اجتماع الفريق' })).toHaveCount(1)
  await expect(page.locator('.fw-cal__list').getByText('اجتماع الفريق')).toBeVisible()
  await page.getByRole('button', { name: 'الأسبوع الجاي' }).click()
  await expect(page.locator('.fw-cal__list').getByText('اجتماع الفريق')).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-calendar-week.png' })
})

test('the agenda lists what is coming, grouped by day', async ({ page }) => {
  await page.goto('/index.html#/calendar')
  await seed(page)
  await page.reload()

  await page.getByRole('button', { name: 'أجندة', exact: true }).click()
  await expect(page.locator('.fw-cal__agenda')).toHaveCount(1)
  await expect(page.getByText('اجتماع الفريق')).toBeVisible()
  await expect(page.getByText('مراجعة التصميم')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-calendar-agenda.png' })
})

test('an event that clashes with another warns first and is marked after saving', async ({ page }) => {
  await page.goto('/index.html#/calendar')
  await seed(page)
  await page.reload()

  await page.getByRole('button', { name: 'موعد جديد' }).first().click()
  await page.getByLabel('اسم الموعد').fill('مكالمة سريعة')
  await page.getByRole('button', { name: 'من مساءً' }).click()
  await page.getByLabel('من الساعة').selectOption('12')
  await page.getByLabel('من الدقيقة').selectOption('45')
  await page.getByLabel('إلى الساعة').selectOption('1')
  await page.getByLabel('إلى الدقيقة').selectOption('30')
  await page.getByRole('button', { name: 'إلى مساءً' }).click()
  await expect(page.getByRole('button', { name: 'من مساءً' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('input[type="time"]')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('اجتماع الفريق')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-calendar-clash.png' })
  await page.getByRole('button', { name: 'حفظ الموعد' }).click()

  await expect(page.locator('.fw-cal__clash')).toHaveCount(2)
  await page.reload()
  await expect(page.locator('.fw-cal__clash')).toHaveCount(2)
})

test('events that do not overlap carry no clash mark', async ({ page }) => {
  await page.goto('/index.html#/calendar')
  await seed(page)
  await page.reload()
  await expect(page.locator('.fw-cal__clash')).toHaveCount(0)
})

test('the new event sheet names the day in Arabic, not as 2026-12-16', async ({ page }) => {
  await page.goto('/index.html#/calendar')
  await page.getByRole('button', { name: 'موعد جديد' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'موعد جديد' })
  await expect(dialog).not.toContainText(/\d{4}-\d{2}-\d{2}/)
  await expect(dialog).toContainText(/\d+ (يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر) \d{4}/)
})

test('a weekly event shows up every week without copying rows', async ({ page }) => {
  await page.goto('/index.html#/calendar')
  await page.getByRole('button', { name: 'موعد جديد' }).click()
  await page.getByLabel('اسم الموعد').fill('ستانداب الأسبوع')
  await page.locator('.fw-editor__row').filter({ hasText: 'تكرار' }).getByText('كل أسبوع').click()
  await page.getByRole('button', { name: 'حفظ الموعد' }).click()

  await expect(page.locator('.fw-cal__item').filter({ hasText: 'ستانداب الأسبوع' })).toBeVisible()
  // next week carries it too, from the same row
  await page.getByRole('button', { name: 'أسبوع' }).click()
  await page.getByRole('button', { name: 'الأسبوع الجاي' }).click()
  await expect(page.locator('.fw-cal__item').filter({ hasText: 'ستانداب الأسبوع' })).toBeVisible()
  await page.screenshot({ path: '/downloads/fw-cal-recurring.png' })

  const rows = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(r => {
      const q = indexedDB.open('freeway')
      q.onsuccess = () => r(q.result)
    })
    const all = await new Promise<unknown[]>(r => {
      const q = db.transaction('events').objectStore('events').getAll()
      q.onsuccess = () => r(q.result)
    })
    db.close()
    return all.length
  })
  expect(rows).toBe(1)
})

test('an event can be written in another time zone, and a calendar can be switched off', async ({ page }) => {
  await page.goto('/index.html#/calendar')
  await page.getByRole('button', { name: 'موعد جديد' }).click()
  await page.getByLabel('اسم الموعد').fill('كول مع دبي')
  await page.locator('.fw-editor__row').filter({ hasText: 'التوقيت' }).getByText('دبي').click()
  await page.locator('.fw-editor__row').filter({ hasText: 'التقويم' }).getByText('شغل').click()
  await page.getByRole('button', { name: 'حفظ الموعد' }).click()

  const item = page.locator('.fw-cal__item').filter({ hasText: 'كول مع دبي' })
  await expect(item).toContainText('Dubai')

  // switching the work calendar off hides its events
  await page.locator('.fw-chips').filter({ hasText: 'شغل' }).getByText('شغل').click()
  await expect(item).toHaveCount(0)
  await page.locator('.fw-chips').filter({ hasText: 'شغل' }).getByText('شغل').click()
  await expect(item).toBeVisible()
})

test('dragging on the week grid draws a new event, and dragging an event moves it', async ({ page }) => {
  await page.goto('/index.html#/calendar')
  await page.getByRole('button', { name: 'أسبوع', exact: true }).click()

  const col = page.locator('.fw-wk__col').nth(2)
  const box = await col.boundingBox()
  if (!box) throw new Error('no week column')
  // from 09:00 to 10:30, snapped to half hours
  const x = box.x + box.width / 2
  await page.mouse.move(x, box.y + 2 * 56)
  await page.mouse.down()
  await page.mouse.move(x, box.y + 3.5 * 56, { steps: 8 })
  await page.mouse.up()

  await page.getByLabel('اسم الموعد').fill('مراجعة التصميم')
  await page.getByRole('button', { name: 'حفظ الموعد' }).click()
  const created = page.locator('.fw-wk__ev').filter({ hasText: 'مراجعة التصميم' })
  await expect(created).toHaveCount(1)
  await page.screenshot({ path: '/downloads/fw-cal-grid.png' })

  // drag it two hours later
  const body = created.locator('.fw-wk__body')
  const b = await body.boundingBox()
  if (!b) throw new Error('no event box')
  await page.mouse.move(b.x + b.width / 2, b.y + 6)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + 6 + 2 * 56, { steps: 8 })
  await page.mouse.up()

  // the move is written after the pointer is released, so wait for it before reloading
  await expect(created).toContainText('11:00')
  await page.reload()
  await page.getByRole('button', { name: 'أسبوع', exact: true }).click()
  const after = page.locator('.fw-wk__ev').filter({ hasText: 'مراجعة التصميم' })
  await expect(after).toHaveCount(1)
  await expect(after).toContainText('11:00')

  // the bottom grip makes it longer without moving the start
  const grip = after.locator('.fw-wk__grip')
  const g = await grip.boundingBox()
  if (!g) throw new Error('no grip')
  await page.mouse.move(g.x + g.width / 2, g.y + 3)
  await page.mouse.down()
  await page.mouse.move(g.x + g.width / 2, g.y + 3 + 56, { steps: 6 })
  await page.mouse.up()

  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(r => {
      const q = indexedDB.open('freeway')
      q.onsuccess = () => r(q.result)
    })
    const rows = await new Promise<{ title: string; startAt: string; endAt: string }[]>(r => {
      const q = db.transaction('events').objectStore('events').getAll()
      q.onsuccess = () => r(q.result)
    })
    db.close()
    const mine = rows.find(x => x.title === 'مراجعة التصميم')
    return mine ? [new Date(mine.startAt).getHours(), new Date(mine.endAt).getHours()] : null
  })
  expect(stored).toEqual([11, 13])
})

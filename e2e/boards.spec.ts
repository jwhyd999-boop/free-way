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
        if (db.objectStoreNames.contains('projects')) return db
        db.close()
        await sleep(100)
      }
      throw new Error('freeway never got its stores')
    }
    const now = new Date().toISOString()
    const project = {
      id: 'p1',
      name: 'شغل',
      emoji: '',
      color: '',
      description: '',
      columns: [
        { id: 'todo', title: 'لازم', status: 'todo' },
        { id: 'doing', title: 'شغال', status: 'doing' },
        { id: 'done', title: 'خلص', status: 'done' }
      ],
      archived: false,
      createdAt: now
    }
    const base = {
      description: '',
      priority: 'medium',
      tags: [] as string[],
      subtasks: [] as unknown[],
      blockedBy: [] as string[],
      createdAt: now,
      updatedAt: now,
      postponeCount: 0,
      projectId: 'p1'
    }
    const tasks = [
      { ...base, id: 'c1', title: 'كتابة البريف', status: 'todo', order: 1 },
      { ...base, id: 'c2', title: 'مراجعة الأرقام', status: 'todo', order: 2 },
      { ...base, id: 'c3', title: 'تصميم الشاشة', status: 'doing', order: 3 },
      { ...base, id: 'c4', title: 'تسليم النسخة', status: 'done', order: 4 }
    ]
    for (let attempt = 0; attempt < 40; attempt++) {
      const db = await open()
      try {
        await new Promise<void>((res, rej) => {
          const tx = db.transaction(['projects', 'tasks'], 'readwrite')
          tx.objectStore('projects').put(project)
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

test('a board can be created from the empty state', async ({ page }) => {
  await page.goto('/index.html#/boards')
  await expect(page.getByText('مفيش بورد لسه')).toBeVisible()

  await page.getByRole('button', { name: 'اعمل بورد' }).first().click()
  await page.getByLabel('اسم البورد').fill('شغل')
  await page.getByRole('button', { name: 'اعمل البورد' }).click()

  await expect(page.locator('.fw-bcol')).toHaveCount(3)
})

test('cards sit in their columns and the progress line adds up', async ({ page }) => {
  await page.goto('/index.html#/boards')
  await seed(page)
  await page.reload()

  await expect(page.locator('.fw-bcard')).toHaveCount(4)
  await expect(page.locator('.fw-bprog__v')).toHaveText('1 من 4')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-boards.png' })
})

test('a card dragged to another column changes its status and stays there', async ({ page }) => {
  await page.goto('/index.html#/boards')
  await seed(page)
  await page.reload()

  const card = page.locator('.fw-bcard').filter({ hasText: 'كتابة البريف' }).first()
  const target = page.locator('.fw-bcol').nth(1)
  const from = (await card.boundingBox())!
  const to = (await target.boundingBox())!

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2, { steps: 4 })
  await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 14 })
  await page.mouse.up()

  await expect(page.locator('.fw-bcol').nth(1).locator('.fw-bcard')).toHaveCount(2)
  await page.reload()
  await expect(page.locator('.fw-bcol').nth(1).locator('.fw-bcard')).toHaveCount(2)
})

test('a board keeps the columns the user names, and they come back after a reload', async ({ page }) => {
  await page.goto('/index.html#/boards')
  await seed(page)
  await page.reload()

  await page.getByRole('button', { name: 'أعمدة البورد' }).click()
  await expect(page.getByRole('dialog', { name: 'أعمدة البورد' })).toBeVisible()

  await page.getByLabel('اسم العمود 1').fill('بكرة')
  await page.getByRole('button', { name: 'عمود جديد' }).click()
  const rows = page.locator('.fw-coled__row')
  await expect(rows).toHaveCount(4)
  await rows.nth(3).getByRole('button', { name: 'شغال' }).click()
  await rows.nth(3).locator('input').fill('مستني رد')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/downloads/fw-board-columns.png' })

  await page.getByRole('button', { name: 'احفظ الأعمدة' }).click()
  await expect(page.locator('.fw-bcol')).toHaveCount(4)
  await expect(page.locator('.fw-bcol__t').first()).toHaveText('بكرة')

  await page.reload()
  await expect(page.locator('.fw-bcol')).toHaveCount(4)
  await expect(page.locator('.fw-bcol__t').first()).toHaveText('بكرة')
  await expect(page.locator('.fw-bcol__t').last()).toHaveText('مستني رد')
})

test('a card dropped on another card sits above it, and that order stays after a reload', async ({ page }) => {
  await page.goto('/index.html#/boards')
  await seed(page)
  await page.reload()

  const column = page.locator('.fw-bcol').nth(0)
  await expect(column.locator('.fw-bcard')).toHaveCount(2)
  const first = column.locator('.fw-bcard').nth(0)
  const second = column.locator('.fw-bcard').nth(1)
  await expect(first).toContainText('كتابة البريف')

  const from = (await second.boundingBox())!
  const to = (await first.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 - 10, { steps: 4 })
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 14 })
  await page.mouse.up()

  await expect(column.locator('.fw-bcard').nth(0)).toContainText('مراجعة الأرقام')

  await page.reload()
  await expect(column.locator('.fw-bcard').nth(0)).toContainText('مراجعة الأرقام')
  await expect(column.locator('.fw-bcard')).toHaveCount(2)
})

test('a board can start from a template, and its history remembers the moves', async ({ page }) => {
  await page.goto('/index.html#/boards')
  await page.getByRole('button', { name: 'بورد جديد' }).click()
  await page.locator('.fw-editor__row').filter({ hasText: 'يبدأ من' }).getByText('سبرنت').click()
  await page.getByLabel('اسم البورد').fill('سبرنت ديسمبر')
  await page.getByRole('button', { name: 'اعمل البورد' }).click()

  await expect(page.locator('.fw-bcol')).toHaveCount(4)
  await expect(page.getByText('مراجعة')).toBeVisible()
  await page.screenshot({ path: '/downloads/fw-board-template.png' })

  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(r => {
      const q = indexedDB.open('freeway')
      q.onsuccess = () => r(q.result)
    })
    const boards = await new Promise<{ id: string }[]>(r => {
      const q = db.transaction('projects').objectStore('projects').getAll()
      q.onsuccess = () => r(q.result)
    })
    await new Promise<void>(res => {
      const tx = db.transaction('tasks', 'readwrite')
      tx.objectStore('tasks').put({
        id: 'card-1',
        title: 'شاشة السبرنت',
        description: '',
        status: 'todo',
        priority: 'medium',
        projectId: boards[0].id,
        tags: [],
        subtasks: [],
        blockedBy: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        order: 0,
        postponeCount: 0
      })
      tx.oncomplete = () => res()
    })
    db.close()
  })
  await page.reload()
  await expect(page.getByText('شاشة السبرنت')).toBeVisible()

  const card = page.locator('.fw-bcard').filter({ hasText: 'شاشة السبرنت' })
  const from = await card.boundingBox()
  const to = await page.locator('.fw-bcol').last().boundingBox()
  if (!from || !to) throw new Error('no box')
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 20, { steps: 5 })
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
  await page.mouse.up()
  // the drop has to land before the header is clickable again
  await expect(page.locator('.fw-bcol').last()).toContainText('شاشة السبرنت')

  await page.getByRole('button', { name: 'سجل البورد' }).click()
  await expect(page.getByRole('dialog', { name: 'سجل البورد' })).toContainText('شاشة السبرنت')
  await page.screenshot({ path: '/downloads/fw-board-log.png' })
})

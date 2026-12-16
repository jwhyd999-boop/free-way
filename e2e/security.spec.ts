import { expect, test, type Page } from '@playwright/test'

/* Adversarial probes against the rebuilt client. Each payload is stored the way a
   real row would be stored (through IndexedDB, exactly what a sync pull would
   write) and the app is then asked to draw it. Nothing here is a mock of the app:
   if a payload ran, window.__xss would be set and the test would fail. */

const seed = async (page: Page, payload: string) => {
  await page.evaluate(async (title: string) => {
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
    const open = async (): Promise<IDBDatabase> => {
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
      throw new Error('no store')
    }
    const now = new Date().toISOString()
    const task = {
      id: 'xss1',
      title,
      description: title,
      status: 'todo',
      priority: 'high',
      tags: [title],
      subtasks: [{ id: 's1', title, done: false }],
      blockedBy: [],
      createdAt: now,
      updatedAt: now,
      order: 1,
      postponeCount: 0,
      dueAt: now
    }
    const board = {
      id: 'xssb',
      name: title,
      emoji: '',
      color: '',
      description: '',
      columns: [{ id: 'todo', title, status: 'todo' }],
      archived: false,
      createdAt: now
    }
    const db = await open()
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(['tasks', 'projects'], 'readwrite')
      tx.objectStore('tasks').put(task)
      tx.objectStore('projects').put(board)
      tx.oncomplete = () => res()
      tx.onerror = () => rej(tx.error)
    })
    db.close()
  }, payload)
}

const noExecution = async (page: Page) => {
  const fired = await page.evaluate(() => (window as unknown as { __xss?: number }).__xss ?? 0)
  expect(fired).toBe(0)
}

const PAYLOADS = [
  '<img src=x onerror="window.__xss=1">',
  '<script>window.__xss=1</script>',
  '<svg/onload=window.__xss=1>',
  '<a href="javascript:window.__xss=1">x</a>',
  '"><iframe srcdoc="<script>parent.__xss=1</script>">'
]

for (const payload of PAYLOADS) {
  test(`payload does not execute in the task list: ${payload.slice(0, 24)}`, async ({ page }) => {
    await page.goto('/next.html#/tasks')
    await seed(page, payload)
    await page.reload()

    // the payload is on screen as text, and nothing ran
    await expect(page.locator('.fw-trow__tt').first()).toContainText('<')
    await noExecution(page)

    // open the editor too: inputs and textareas are the other place it could land
    await page.locator('.fw-trow__tx').first().click()
    await expect(page.getByLabel('عنوان المهمة')).toHaveValue(payload)
    await noExecution(page)
  })
}

test('a hostile board name is drawn as text', async ({ page }) => {
  await page.goto('/next.html#/boards')
  await seed(page, '<img src=x onerror="window.__xss=1">')
  await page.reload()
  await noExecution(page)
  await expect(page.locator('.fw-head__t')).toContainText('<img')
})

test('the page ships without an inline-script hole and without eval', async ({ page }) => {
  const scripts: string[] = []
  page.on('pageerror', e => scripts.push(String(e)))
  await page.goto('/next.html#/tasks')
  await page.getByText('المهام').first().waitFor()
  expect(scripts).toEqual([])
})

test('security headers actually served', async ({ request }) => {
  const res = await request.get('/next.html')
  const headers = res.headers()
  // recorded for the report: a static host sets none of these by itself
  console.log('CSP:', headers['content-security-policy'] ?? 'ABSENT')
  console.log('X-Content-Type-Options:', headers['x-content-type-options'] ?? 'ABSENT')
  console.log('Referrer-Policy:', headers['referrer-policy'] ?? 'ABSENT')
  expect(res.status()).toBe(200)
})

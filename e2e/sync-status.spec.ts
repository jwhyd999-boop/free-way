import { expect, test } from './fixtures'

/* The sync card: what is still in the outbox, and what the server refused. */

test('a quiet account says everything is in sync', async ({ page }) => {
  await page.goto('/index.html#/settings')
  await expect(page.getByText('كل حاجة متزامنة')).toBeVisible()
  await expect(page.getByRole('button', { name: /جرّب تاني/ })).toHaveCount(0)
})

test('a row the server refused shows on Today and in settings, and can be cleared', async ({ page }) => {
  // a refused write, exactly as the queue buries it
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('freeway')
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction('syncDead', 'readwrite')
        tx.objectStore('syncDead').put({
          key: 'tasks:1',
          table: 'tasks',
          row: { id: '1' },
          onConflict: 'id',
          attempts: 3,
          nextTry: Date.now(),
          lastError: 'new row violates row-level security policy',
          buriedAt: new Date().toISOString()
        })
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      }
    })
  })

  await page.goto('/index.html#/today')
  await expect(page.getByText(/كتابة السيرفر رفضها/)).toBeVisible()

  await page.goto('/index.html#/settings')
  await expect(page.getByText('1 كتابة السيرفر رفضها')).toBeVisible()
  await expect(page.getByText(/row-level security/)).toBeVisible()

  await page.getByRole('button', { name: 'شيل المرفوضة' }).click()
  await expect(page.getByText('كل حاجة متزامنة')).toBeVisible()
})

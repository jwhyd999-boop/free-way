import { test as base, expect } from '@playwright/test'

/**
 * Every spec runs as a signed-in local user.
 *
 * The rebuilt shell gates itself behind the account screen, which is the right
 * thing for the shipped app and useless for a test that wants to look at a
 * screen. This seeds the same two things the real sign-in writes: a user row in
 * the auth database and the session id the app reads on boot. Nothing here
 * talks to the server.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.goto('/index.html#/today')
    await page.evaluate(async () => {
      const user = {
        id: 'usr-e2e',
        email: 'e2e@gmail.com',
        salt: '',
        hash: '',
        profile: { name: 'مينا', age: null, job: '', hobbies: [], onboarded: true },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }

      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('freeway-auth', 1)
        req.onupgradeneeded = () => {
          const store = req.result.createObjectStore('users', { keyPath: 'id' })
          store.createIndex('email', 'email', { unique: true })
        }
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction('users', 'readwrite')
          tx.objectStore('users').put(user)
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error)
        }
      })

      // the launch offer is not what a module test is looking at
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('freeway')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const db = req.result
          if (!db.objectStoreNames.contains('settings')) return resolve()
          const tx = db.transaction('settings', 'readwrite')
          tx.objectStore('settings').put({ id: 'app', offerSeen: true })
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error)
        }
      })

      localStorage.setItem('freeway.auth.session', user.id)
    })
    await page.reload()
    // the shell has to be mounted before a test can press a shortcut at it
    await page.waitForSelector('.fw-shelf')
    await use(page)
  }
})

export { expect }

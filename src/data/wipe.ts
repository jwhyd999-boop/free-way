/* ============================================================
   FREE WAY — clearing the device copy
   Two callers: "erase all data" in settings, and signing in as a
   different account on a phone that still holds the previous
   account's rows. The second one is the dangerous one: without
   this, the previous user's tasks and money would be pushed up
   under the new account and shown to them.
   ============================================================ */
import { db, defaultSettings } from '../core'
import { moneyDb } from '../money'
import { flush, removeAttachment, wipeRemote } from '../sync'

/**
 * Clears every user row on the device: core tables, money, the sync outbox
 * and its watermark. Device-local choices survive (theme, language, the PIN
 * that locks this phone); account-shaped settings do not.
 */
export async function wipeLocalData(): Promise<void> {
  const settings = await db.settings.get('app').catch(() => undefined)
  await db.transaction(
    'rw',
    [
      db.tasks, db.projects, db.pages, db.views, db.habits, db.habitLogs, db.goals,
      db.sessions, db.events, db.attachments, db.templates, db.syncQueue, db.syncDead,
      db.syncMeta, db.revisions, db.activity, db.settings
    ],
    async () => {
      await Promise.all([
        db.tasks.clear(), db.projects.clear(), db.pages.clear(), db.views.clear(),
        db.habits.clear(), db.habitLogs.clear(), db.goals.clear(), db.sessions.clear(),
        db.events.clear(), db.attachments.clear(), db.templates.clear(),
        db.syncQueue.clear(), db.syncDead.clear(), db.syncMeta.clear(),
        db.revisions.clear(), db.activity.clear()
      ])
      await db.settings.put({
        ...defaultSettings,
        theme: settings?.theme ?? defaultSettings.theme,
        themeChosen: settings?.themeChosen,
        lang: settings?.lang ?? defaultSettings.lang,
        pin: settings?.pin,
        id: 'app'
      })
    }
  )
  await moneyDb.transaction(
    'rw',
    [moneyDb.accounts, moneyDb.txns, moneyDb.budgets, moneyDb.recurring, moneyDb.goals],
    async () => {
      await Promise.all([
        moneyDb.accounts.clear(), moneyDb.txns.clear(), moneyDb.budgets.clear(),
        moneyDb.recurring.clear(), moneyDb.goals.clear()
      ])
    }
  )
}

/**
 * Erase everything, server included. Files go first (a row cascade would
 * orphan the bytes), then the server rows, then the device copy. Best
 * effort on the network side: the device is cleared either way, and the
 * caller is told whether the server confirmed.
 */
export async function eraseAllData(): Promise<{ remote: boolean }> {
  let remote = true
  try {
    const files = await db.attachments.toArray()
    for (const a of files) await removeAttachment(a)
    await wipeRemote()
    // tombstones travel through the outbox: send them before clearing it
    await flush()
  } catch {
    remote = false
  }
  await wipeLocalData()
  return { remote }
}

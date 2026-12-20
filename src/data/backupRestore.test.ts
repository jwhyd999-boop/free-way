import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../core'
import { moneyDb } from '../money'
import { parseBackup } from './backup'
import { buildBackup, restoreBackup } from './backupRestore'

beforeEach(async () => {
  await Promise.all([
    db.tasks.clear(), db.sessions.clear(), db.settings.clear(), db.syncQueue.clear(),
    moneyDb.accounts.clear(), moneyDb.txns.clear(), moneyDb.budgets.clear(),
    moneyDb.recurring.clear(), moneyDb.goals.clear()
  ])
})

describe('backup round trip', () => {
  it('exports money and sessions, and restoring brings them back', async () => {
    await moneyDb.accounts.put({ id: 'a1', name: 'كاش', kind: 'cash', start: 100, createdAt: '2026-01-01' })
    await moneyDb.txns.put({ id: 't1', accountId: 'a1', kind: 'out', amount: 40, category: 'أكل', at: '2026-01-02' })
    await db.sessions.put({
      id: 's1', startedAt: '2026-01-01T10:00:00.000Z', endedAt: '2026-01-01T10:25:00.000Z',
      minutes: 25, mode: 'focus'
    })

    const text = JSON.stringify(await buildBackup())
    const parsed = parseBackup(text)
    expect(parsed.ok).toBe(true)
    expect(parsed.counts.moneyTxns).toBe(1)
    expect(parsed.counts.sessions).toBe(1)

    await moneyDb.accounts.clear()
    await moneyDb.txns.clear()
    await db.sessions.clear()
    const report = await restoreBackup(parsed.data!)
    expect(report.restored).toBeGreaterThanOrEqual(3)
    expect(await moneyDb.accounts.count()).toBe(1)
    expect((await moneyDb.txns.get('t1'))?.amount).toBe(40)
    expect(await db.sessions.count()).toBe(1)
  })

  it('restoring an old backup without money leaves the money alone', async () => {
    await moneyDb.accounts.put({ id: 'a1', name: 'كاش', kind: 'cash', start: 100, createdAt: '2026-01-01' })
    const old = parseBackup(JSON.stringify({ version: 2, tasks: [] }))
    expect(old.ok).toBe(true)
    await restoreBackup(old.data!)
    expect(await moneyDb.accounts.count()).toBe(1)
  })

  it('restore never writes a PIN from the file and keeps the device lock', async () => {
    await db.settings.put({ id: 'app', pin: 'pbkdf2$device' } as never)
    const parsed = parseBackup(
      JSON.stringify({ version: 3, settings: { theme: 'light', pin: 'pbkdf2$from-file' } })
    )
    expect(parsed.ok).toBe(true)
    await restoreBackup(parsed.data!)
    const settings = await db.settings.get('app')
    expect(settings?.pin).toBe('pbkdf2$device')
    expect(settings?.theme).toBe('light')
  })
})

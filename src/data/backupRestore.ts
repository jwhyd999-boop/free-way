/* ============================================================
   FREE WAY — putting a validated backup back
   The rows here have already been through zod (src/data/backup.ts).
   This module only decides what reaches Dexie and what the server
   has to hear about afterwards.

   A table the file does not carry is left alone: an old backup
   must not wipe money it never knew about. A table the file does
   carry replaces what is on the device, and the same rows are
   queued for the server so the restore is not local-only.
   ============================================================ */
import {
  db,
  type Attachment,
  type CalEvent,
  type FocusSession,
  type Goal,
  type Habit,
  type HabitLog,
  type Page,
  type Project,
  type SavedView,
  type Settings,
  type Task,
  type Template
} from '../core'
import { moneyDb, type Budget, type Goal as MoneyGoal, type MoneyAccount, type Recurring, type Txn } from '../money'
import {
  enqueue,
  attachmentRow,
  pushBudget,
  pushEvent,
  pushGoal,
  pushHabit,
  pushHabitLog,
  pushMoneyAccount,
  pushNote,
  pushProject,
  pushRecurring,
  pushSettings,
  pushTask,
  pushTemplate,
  pushTxn
} from '../sync'
import type { Backup } from './backup'

export interface RestoreReport {
  restored: number
  /** tables the file carried that this version does not write */
  skipped: string[]
}

type Replaceable<T> = { clear: () => Promise<void>; bulkPut: (rows: T[]) => Promise<unknown> }

export async function restoreBackup(data: Backup): Promise<RestoreReport> {
  let restored = 0
  const replace = async <T>(table: Replaceable<T>, rows: T[] | undefined) => {
    if (rows === undefined) return
    await table.clear()
    if (rows.length) await table.bulkPut(rows)
    restored += rows.length
  }

  await db.transaction(
    'rw',
    [
      db.tasks, db.pages, db.habits, db.habitLogs, db.events, db.projects, db.settings,
      db.sessions, db.goals, db.views, db.attachments, db.templates
    ],
    async () => {
      await replace(db.tasks, data.tasks as unknown as Task[] | undefined)
      await replace(db.pages, data.pages as unknown as Page[] | undefined)
      await replace(db.habits, data.habits as unknown as Habit[] | undefined)
      await replace(db.habitLogs, data.habitLogs as unknown as HabitLog[] | undefined)
      await replace(db.events, data.events as unknown as CalEvent[] | undefined)
      await replace(db.projects, data.projects as unknown as Project[] | undefined)
      await replace(db.sessions, data.sessions as unknown as FocusSession[] | undefined)
      await replace(db.goals, data.goals as unknown as Goal[] | undefined)
      await replace(db.views, data.views as unknown as SavedView[] | undefined)
      await replace(db.templates, data.templates as unknown as Template[] | undefined)
      if (data.attachments !== undefined) {
        // bytes that only exist on this device survive a restore of their metadata
        const localBlobs = new Map((await db.attachments.toArray()).filter(a => a.blob).map(a => [a.id, a.blob!]))
        const rows = (data.attachments as unknown as Attachment[]).map(a => ({ ...a, blob: localBlobs.get(a.id) }))
        await replace(db.attachments, rows)
      }
      if (data.settings) {
        const current = (await db.settings.get('app')) ?? null
        // the PIN is device-local: a backup never carries it back onto a new
        // phone, and restoring one must not clear the lock this phone has
        const { pin: _pin, ...safe } = data.settings
        await db.settings.put({ ...(current ?? {}), ...safe, pin: current?.pin, id: 'app' } as never)
      }
    }
  )

  // money lives in its own database
  await moneyDb.transaction(
    'rw',
    [moneyDb.accounts, moneyDb.txns, moneyDb.budgets, moneyDb.recurring, moneyDb.goals],
    async () => {
      await replace(moneyDb.accounts, data.moneyAccounts as unknown as MoneyAccount[] | undefined)
      await replace(moneyDb.txns, data.moneyTxns as unknown as Txn[] | undefined)
      await replace(moneyDb.budgets, data.moneyBudgets as unknown as Budget[] | undefined)
      await replace(moneyDb.recurring, data.moneyRecurring as unknown as Recurring[] | undefined)
      await replace(moneyDb.goals, data.moneyGoals as unknown as MoneyGoal[] | undefined)
    }
  )

  // the server hears about the restore, or the next pull would undo it
  data.tasks?.forEach(t => pushTask(t as unknown as Task))
  data.pages?.forEach(p => pushNote(p as unknown as Page))
  data.habits?.forEach(h => pushHabit(h as unknown as Habit))
  data.habitLogs?.forEach(l => pushHabitLog(l as unknown as HabitLog))
  data.events?.forEach(e => pushEvent(e as unknown as CalEvent))
  data.projects?.forEach(p => pushProject(p as unknown as Project))
  data.templates?.forEach(t => pushTemplate(t as unknown as Template))
  data.attachments?.forEach(a => {
    const row = a as unknown as Attachment
    if (row.path) enqueue('attachments', attachmentRow(row))
  })
  data.moneyAccounts?.forEach(a => pushMoneyAccount(a as unknown as MoneyAccount))
  data.moneyTxns?.forEach(t => pushTxn(t as unknown as Txn))
  data.moneyBudgets?.forEach(b => pushBudget(b as unknown as Budget))
  data.moneyRecurring?.forEach(r => pushRecurring(r as unknown as Recurring))
  data.moneyGoals?.forEach(g => pushGoal(g as unknown as MoneyGoal))
  if (data.settings) {
    const current = await db.settings.get('app')
    if (current) pushSettings(current as Settings)
  }

  return { restored, skipped: [] }
}

/** What the export button writes: everything the app holds, metadata only for files. */
export async function buildBackup(): Promise<Record<string, unknown>> {
  const [
    tasks, projects, pages, habits, habitLogs, sessions, events, settings,
    attachments, templates, goals, views,
    moneyAccounts, moneyTxns, moneyBudgets, moneyRecurring, moneyGoals
  ] = await Promise.all([
    db.tasks.toArray(),
    db.projects.toArray(),
    db.pages.toArray(),
    db.habits.toArray(),
    db.habitLogs.toArray(),
    db.sessions.toArray(),
    db.events.toArray(),
    db.settings.get('app'),
    db.attachments.toArray(),
    db.templates.toArray(),
    db.goals.toArray(),
    db.views.toArray(),
    moneyDb.accounts.toArray(),
    moneyDb.txns.toArray(),
    moneyDb.budgets.toArray(),
    moneyDb.recurring.toArray(),
    moneyDb.goals.toArray()
  ])

  const { pin: _pin, ...safeSettings } = settings ?? {}

  return {
    version: 3,
    exportedAt: new Date().toISOString(),
    settings: safeSettings,
    tasks,
    projects,
    pages,
    habits,
    habitLogs,
    sessions,
    events,
    goals,
    views,
    // a file row travels as metadata only: the file itself stays in the bucket
    attachments: attachments.map(({ blob: _blob, ...meta }) => meta),
    templates,
    moneyAccounts,
    moneyTxns,
    moneyBudgets,
    moneyRecurring,
    moneyGoals
  }
}

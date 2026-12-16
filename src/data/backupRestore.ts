/* ============================================================
   FREE WAY — putting a validated backup back
   The rows here have already been through zod (src/data/backup.ts).
   This module only decides what reaches Dexie and what the server
   has to hear about afterwards.
   ============================================================ */
import { db, type CalEvent, type Habit, type HabitLog, type Page, type Task } from '../core'
import { pushEvent, pushHabit, pushHabitLog, pushNote, pushTask } from '../sync'
import type { Backup } from './backup'

export interface RestoreReport {
  restored: number
  /** tables the file carried that this version does not write */
  skipped: string[]
}

/**
 * Replaces the rows of every table the backup covers, in one transaction, and
 * queues the same rows for the server so the restore is not local-only.
 */
export async function restoreBackup(data: Backup): Promise<RestoreReport> {
  const tasks = data.tasks as unknown as Task[]
  const pages = data.pages as unknown as Page[]
  const habits = data.habits as unknown as Habit[]
  const logs = data.habitLogs as unknown as HabitLog[]
  const events = data.events as unknown as CalEvent[]
  const projects = data.projects

  await db.transaction('rw', [db.tasks, db.pages, db.habits, db.habitLogs, db.events, db.projects, db.settings], async () => {
    await Promise.all([
      db.tasks.clear(),
      db.pages.clear(),
      db.habits.clear(),
      db.habitLogs.clear(),
      db.events.clear(),
      db.projects.clear()
    ])
    if (tasks.length) await db.tasks.bulkPut(tasks)
    if (pages.length) await db.pages.bulkPut(pages)
    if (habits.length) await db.habits.bulkPut(habits)
    if (logs.length) await db.habitLogs.bulkPut(logs)
    if (events.length) await db.events.bulkPut(events)
    if (projects.length) await db.projects.bulkPut(projects as never)
    if (data.settings) {
      const current = (await db.settings.get('app')) ?? null
      // the PIN is device-local: a backup never carries it back onto a new phone
      const { pin: _pin, ...safe } = data.settings
      await db.settings.put({ ...(current ?? {}), ...safe, id: 'app' } as never)
    }
  })

  for (const t of tasks) pushTask(t)
  for (const p of pages) pushNote(p)
  for (const h of habits) pushHabit(h)
  for (const l of logs) pushHabitLog(l)
  for (const e of events) pushEvent(e)

  const skipped = ['goals', 'views', 'attachments', 'templates'].filter(
    k => ((data as Record<string, unknown>)[k] as unknown[] | undefined)?.length
  )

  return { restored: tasks.length + pages.length + habits.length + logs.length + events.length + projects.length, skipped }
}

/** What the export button writes: the tables this build owns, metadata only for files. */
export async function buildBackup(): Promise<Record<string, unknown>> {
  const [tasks, projects, pages, habits, habitLogs, sessions, events, settings, attachments, templates] = await Promise.all([
    db.tasks.toArray(),
    db.projects.toArray(),
    db.pages.toArray(),
    db.habits.toArray(),
    db.habitLogs.toArray(),
    db.sessions.toArray(),
    db.events.toArray(),
    db.settings.get('app'),
    db.attachments.toArray(),
    db.templates.toArray()
  ])

  const { pin: _pin, ...safeSettings } = settings ?? {}

  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: safeSettings,
    tasks,
    projects,
    pages,
    habits,
    habitLogs,
    sessions,
    events,
    // a file row travels as metadata only: the file itself stays in the bucket
    attachments: attachments.map(({ blob: _blob, ...meta }) => meta),
    templates
  }
}

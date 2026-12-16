/* ============================================================
   FREE WAY — writes
   Every mutation of user data goes through this file: it writes
   Dexie first (the screen repaints immediately, even offline)
   and then hands the same row to the sync queue. Nothing else
   in src/app or src/features calls db.* directly for a write.
   ============================================================ */
import { db, uid, nowISO, type Task, type HabitLog, type Status, type CalEvent, type Project, type Page } from '../core'
import { pushTask, pushHabitLog, pushDelete, pushEvent, pushNote } from '../sync'

/** The Supabase table name a tombstone has to be queued against. */
const HABIT_LOGS = 'habit_logs'

export async function createTask(patch: Partial<Task>): Promise<Task> {
  const now = nowISO()
  const task: Task = {
    id: uid(),
    title: '',
    description: '',
    status: 'todo',
    priority: 'medium',
    tags: [],
    subtasks: [],
    blockedBy: [],
    createdAt: now,
    updatedAt: now,
    order: Date.now(),
    postponeCount: 0,
    ...patch
  }
  await db.tasks.put(task)
  pushTask(task)
  return task
}

export async function setTaskStatus(id: string, status: Status): Promise<void> {
  const task = await db.tasks.get(id)
  if (!task) return
  const now = nowISO()
  const next: Task = {
    ...task,
    status,
    updatedAt: now,
    completedAt: status === 'done' ? now : undefined
  }
  await db.tasks.put(next)
  pushTask(next)
}

/** Returns true when the habit is now ticked for that day. */
export async function toggleHabit(habitId: string, day: string): Promise<boolean> {
  const existing = await db.habitLogs
    .where('habitId')
    .equals(habitId)
    .filter(l => l.date.slice(0, 10) === day.slice(0, 10))
    .first()

  if (existing) {
    await db.habitLogs.delete(existing.id)
    pushDelete(HABIT_LOGS, existing.id)
    return false
  }

  const log: HabitLog = { id: uid(), habitId, date: day }
  await db.habitLogs.put(log)
  pushHabitLog(log)
  return true
}

export async function updateTask(id: string, patch: Partial<Task>): Promise<void> {
  const task = await db.tasks.get(id)
  if (!task) return
  const next: Task = { ...task, ...patch, id: task.id, updatedAt: nowISO() }
  await db.tasks.put(next)
  pushTask(next)
}

/** A delete is a tombstone: the row goes locally, the server keeps the mark. */
export async function removeTask(id: string): Promise<void> {
  await db.tasks.delete(id)
  pushDelete('tasks', id)
}

export async function saveEvent(patch: Partial<CalEvent> & { title: string; startAt: string; endAt: string }): Promise<CalEvent> {
  const existing = patch.id ? await db.events.get(patch.id) : undefined
  const now = nowISO()
  const event: CalEvent = {
    id: existing?.id ?? uid(),
    title: patch.title,
    startAt: patch.startAt,
    endAt: patch.endAt,
    locked: existing?.locked ?? false,
    color: patch.color ?? existing?.color,
    taskId: patch.taskId ?? existing?.taskId,
    updatedAt: now
  }
  await db.events.put(event)
  pushEvent(event)
  return event
}

export async function removeEvent(id: string): Promise<void> {
  await db.events.delete(id)
  pushDelete('calendar_events', id)
}

/**
 * A board is a project. Projects have no server table yet, so a board lives on
 * this device until one exists: the board screen says so rather than pretending.
 */
export async function createBoard(
  name: string,
  columns: { id: string; title: string; status: Status }[]
): Promise<Project> {
  const board: Project = {
    id: uid(),
    name,
    emoji: '',
    color: '',
    description: '',
    columns,
    archived: false,
    createdAt: nowISO()
  }
  await db.projects.put(board)
  return board
}

export async function createNote(patch: Partial<Page> = {}): Promise<Page> {
  const now = nowISO()
  const page: Page = {
    id: uid(),
    title: '',
    icon: '',
    tags: [],
    blocks: [],
    html: '',
    createdAt: now,
    updatedAt: now,
    ...patch
  }
  await db.pages.put(page)
  pushNote(page)
  return page
}

export async function updateNote(id: string, patch: Partial<Page>): Promise<void> {
  const page = await db.pages.get(id)
  if (!page) return
  const next: Page = { ...page, ...patch, id: page.id, updatedAt: nowISO() }
  await db.pages.put(next)
  pushNote(next)
}

export async function removeNote(id: string): Promise<void> {
  await db.pages.delete(id)
  pushDelete('notes', id)
}

/** Puts a deleted note back exactly as it was (the undo path). */
export async function restoreNote(page: Page): Promise<void> {
  await db.pages.put({ ...page, updatedAt: nowISO() })
  pushNote({ ...page, updatedAt: nowISO() })
}

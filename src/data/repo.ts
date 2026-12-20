/* ============================================================
   FREE WAY — writes
   Every mutation of user data goes through this file: it writes
   Dexie first (the screen repaints immediately, even offline)
   and then hands the same row to the sync queue. Nothing else
   in src/app or src/features calls db.* directly for a write.
   ============================================================ */
import {
  db,
  uid,
  nowISO,
  defaultSettings,
  type Task,
  type Habit,
  type HabitLog,
  type FocusSession,
  type Settings,
  type Status,
  type CalEvent,
  type Project,
  type Page,
  type NoteRevision,
  type Attachment,
  type Template,
  type BoardActivity
} from '../core'
import { nextDue } from '../features/tasks/selectors'
import {
  attachmentUrl,
  pushTask,
  pushHabit,
  pushHabitLog,
  pushDelete,
  pushEvent,
  pushNote,
  pushProject,
  pushSettings,
  pushTemplate,
  purgeAttachmentsFor,
  removeAttachment,
  uploadAttachment
} from '../sync'

/** The Supabase table name a tombstone has to be queued against. */
const HABIT_LOGS = 'habit_logs'
const HABITS = 'habits'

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

/**
 * Finishing a recurring task hands the series to a fresh copy due on the next
 * date. The finished one stops recurring, so un-ticking and ticking it again
 * cannot spawn a second copy. Returns the copy, or null when there is nothing to add.
 */
function followUp(task: Task, now: string): Task | null {
  if (!task.recurrence || !task.dueAt) return null
  const due = nextDue(task.dueAt, task.recurrence, new Date(now))
  if (!due) return null
  const shift = new Date(due).getTime() - new Date(task.dueAt).getTime()
  return {
    ...task,
    id: uid(),
    status: 'todo',
    dueAt: due,
    startAt: task.startAt ? new Date(new Date(task.startAt).getTime() + shift).toISOString() : undefined,
    reminderAt: task.reminderAt ? new Date(new Date(task.reminderAt).getTime() + shift).toISOString() : undefined,
    subtasks: task.subtasks.map(s => ({ ...s, id: uid(), done: false })),
    completedAt: undefined,
    createdAt: now,
    updatedAt: now,
    order: Date.now(),
    postponeCount: 0
  }
}

export async function setTaskStatus(id: string, status: Status): Promise<void> {
  const task = await db.tasks.get(id)
  if (!task) return
  const now = nowISO()
  const finishing = status === 'done' && task.status !== 'done'
  const copy = finishing ? followUp(task, now) : null
  const next: Task = {
    ...task,
    status,
    updatedAt: now,
    completedAt: status === 'done' ? now : undefined,
    recurrence: copy ? undefined : task.recurrence
  }
  await db.tasks.put(next)
  pushTask(next)
  if (copy) {
    await db.tasks.put(copy)
    pushTask(copy)
  }
}

/** Several tasks at once: one status for all of them, recurring ones included. */
export async function setManyStatus(ids: string[], status: Status): Promise<void> {
  for (const id of ids) await setTaskStatus(id, status)
}

/** Move several tasks to the same day, keeping each one's time of day. */
export async function setManyDue(ids: string[], day: string): Promise<void> {
  const rows = await db.tasks.bulkGet(ids)
  const now = nowISO()
  const [y, m, d] = day.split('-').map(Number)
  const writes: Task[] = []
  for (const t of rows) {
    if (!t) continue
    const prev = t.dueAt ? new Date(t.dueAt) : null
    const due = new Date(y, m - 1, d, prev ? prev.getHours() : 23, prev ? prev.getMinutes() : 59, 0, 0).toISOString()
    writes.push({ ...t, dueAt: due, updatedAt: now, postponeCount: (t.postponeCount ?? 0) + 1 })
  }
  if (!writes.length) return
  await db.tasks.bulkPut(writes)
  writes.forEach(pushTask)
}

/** Several deletes in one go. The snapshot is what an undo needs to bring them back. */
export async function removeMany(ids: string[]): Promise<Task[]> {
  const rows = (await db.tasks.bulkGet(ids)).filter((t): t is Task => !!t)
  await db.tasks.bulkDelete(rows.map(t => t.id))
  rows.forEach(t => pushDelete('tasks', t.id))
  return rows
}

export async function restoreTasks(rows: Task[]): Promise<void> {
  if (!rows.length) return
  await db.tasks.bulkPut(rows)
  rows.forEach(pushTask)
}

/**
 * Put a card where it was dropped: the status of the column it landed in, and
 * the order of the list it landed in. Only the rows that actually moved are
 * written and pushed, so dropping one card does not resend the whole column.
 */
export async function moveCard(id: string, status: Status, orderedIds: string[]): Promise<void> {
  const now = nowISO()
  const before = await db.tasks.get(id)
  const rows = await db.tasks.bulkGet(orderedIds)
  const writes: Task[] = []
  rows.forEach((task, i) => {
    if (!task) return
    const nextStatus = task.id === id ? status : task.status
    if (task.order === i && task.status === nextStatus) return
    const next: Task = { ...task, order: i, status: nextStatus, updatedAt: now }
    if (task.id === id) next.completedAt = status === 'done' ? now : undefined
    if (task.id === id && status === 'done' && task.status !== 'done') {
      const copy = followUp(task, now)
      if (copy) {
        next.recurrence = undefined
        writes.push(copy)
      }
    }
    writes.push(next)
  })
  if (before && before.projectId && before.status !== status) {
    void logBoard({
      projectId: before.projectId,
      taskId: before.id,
      kind: status === 'done' ? 'done' : before.status === 'done' ? 'reopened' : 'moved',
      title: before.title,
      from: before.status,
      to: status,
      at: now
    })
  }
  if (writes.length === 0) return
  await db.tasks.bulkPut(writes)
  writes.forEach(pushTask)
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
  await purgeAttachmentsFor(id)
  await db.tasks.delete(id)
  pushDelete('tasks', id)
}

export async function saveEvent(
  patch: Partial<CalEvent> & { title: string; startAt: string; endAt: string }
): Promise<CalEvent> {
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
    calendarId: patch.calendarId ?? existing?.calendarId,
    recurrence: patch.recurrence ?? existing?.recurrence,
    tz: patch.tz ?? existing?.tz,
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

/** A board is a project: the name and the columns live on the project row. */
export async function createBoard(
  name: string,
  columns: { id: string; title: string; status: Status; limit?: number }[]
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
  pushProject(board)
  void logBoard({ projectId: board.id, kind: 'board', title: board.name, at: board.createdAt })
  return board
}

/** Rename a board or change its columns. The same row, so the server sees one update. */
export async function saveBoard(project: Project, patch: Partial<Pick<Project, 'name' | 'columns'>>): Promise<Project> {
  const next: Project = { ...project, ...patch }
  await db.projects.put(next)
  pushProject(next)
  if (patch.name && patch.name !== project.name) {
    void logBoard({ projectId: project.id, kind: 'board', title: patch.name, at: nowISO() })
  }
  if (patch.columns) {
    void logBoard({ projectId: project.id, kind: 'columns', title: String(patch.columns.length), at: nowISO() })
  }
  return next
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
  if ((patch.html !== undefined && patch.html !== page.html) || (patch.title !== undefined && patch.title !== page.title)) {
    await keepRevision(page)
  }
  const next: Page = { ...page, ...patch, id: page.id, updatedAt: nowISO() }
  await db.pages.put(next)
  pushNote(next)
}

/** How many past versions of one note are kept. */
export const REVISION_KEEP = 30

/**
 * Saves the version that is about to be replaced. An identical copy is not kept
 * twice, and the oldest ones fall off, so a long writing session cannot fill the
 * device with copies.
 */
async function keepRevision(page: Page): Promise<void> {
  const mine = await db.revisions.where('pageId').equals(page.id).toArray()
  const newest = mine.sort((a, b) => b.at.localeCompare(a.at))[0]
  if (newest && newest.html === (page.html ?? '') && newest.title === page.title) return
  await db.revisions.add({
    id: uid(),
    pageId: page.id,
    title: page.title,
    html: page.html ?? '',
    at: new Date().toISOString()
  })
  const all = (await db.revisions.where('pageId').equals(page.id).toArray()).sort((a, b) => b.at.localeCompare(a.at))
  for (const old of all.slice(REVISION_KEEP)) await db.revisions.delete(old.id)
}

/** Past versions of a note, newest first. */
export async function noteRevisions(pageId: string): Promise<NoteRevision[]> {
  const rows = await db.revisions.where('pageId').equals(pageId).toArray()
  return rows.sort((a, b) => b.at.localeCompare(a.at))
}

/** Puts a past version back, and keeps what was there so the restore is itself undoable. */
export async function restoreRevision(pageId: string, revision: NoteRevision): Promise<void> {
  await updateNote(pageId, { title: revision.title, html: revision.html })
}

/** A folder is a note with the folder icon: no new column, and it syncs like any note. */
export async function createFolder(title = 'فولدر جديد', parentId?: string): Promise<Page> {
  return createNote({ title, icon: 'folder', parentId })
}

/** Puts a note inside a folder, or back at the top level. */
export async function moveNote(id: string, parentId?: string): Promise<void> {
  const page = await db.pages.get(id)
  if (!page || page.id === parentId) return
  await updateNote(id, { parentId })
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

/* ---------- habits ---------- */

export async function createHabit(patch: Partial<Habit> & { name: string }): Promise<Habit> {
  const now = nowISO()
  const habit: Habit = {
    ...patch,
    id: uid(),
    name: patch.name.trim(),
    icon: patch.icon ?? 'heart',
    targetPerWeek: patch.targetPerWeek ?? 7,
    archived: patch.archived ?? false,
    createdAt: now,
    updatedAt: now
  }
  await db.habits.put(habit)
  pushHabit(habit)
  return habit
}

export async function updateHabit(id: string, patch: Partial<Habit>): Promise<void> {
  const habit = await db.habits.get(id)
  if (!habit) return
  const next: Habit = { ...habit, ...patch, id: habit.id, updatedAt: nowISO() }
  await db.habits.put(next)
  pushHabit(next)
}

/** Archiving keeps the history; the habit just stops showing up. */
export async function archiveHabit(id: string): Promise<void> {
  await updateHabit(id, { archived: true })
}

export async function restoreHabit(id: string): Promise<void> {
  await updateHabit(id, { archived: false })
}

/** Only for a habit that never had a log worth keeping. */
export async function removeHabit(id: string): Promise<void> {
  const logs = await db.habitLogs.where('habitId').equals(id).toArray()
  await db.transaction('rw', [db.habits, db.habitLogs], async () => {
    await db.habits.delete(id)
    if (logs.length) await db.habitLogs.bulkDelete(logs.map(l => l.id))
  })
  for (const l of logs) pushDelete(HABIT_LOGS, l.id)
  pushDelete(HABITS, id)
}

/* ---------- focus ---------- */

/** Sessions stay on the device: there is no sessions table on the server yet. */
export async function addSession(session: Omit<FocusSession, 'id'> & { id?: string }): Promise<FocusSession> {
  const row: FocusSession = { ...session, id: session.id ?? uid() }
  await db.sessions.put(row)
  return row
}

export async function removeSession(id: string): Promise<void> {
  await db.sessions.delete(id)
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const current = (await db.settings.get('app')) ?? defaultSettings
  const next = { ...current, ...patch, id: 'app' as const }
  await db.settings.put(next)
  // settings sync like everything else (settingsRow strips the device PIN);
  // without this a pull would overwrite every local change with the old copy
  pushSettings(next)
}

/* ---------- files on a task or a note ---------- */
/** Keeps the file on the device first, then sends it up when there is a connection. */
export async function addFile(ownerType: 'task' | 'page', ownerId: string, file: File): Promise<Attachment> {
  const row: Attachment = {
    id: uid(),
    ownerType,
    ownerId,
    name: file.name || 'ملف',
    mime: file.type || 'application/octet-stream',
    size: file.size,
    blob: file,
    createdAt: nowISO()
  }
  await db.attachments.add(row)
  void uploadAttachment(row)
  return row
}

/** Files of one task or one note, oldest first. */
export async function filesOf(ownerId: string, ownerType: 'task' | 'page'): Promise<Attachment[]> {
  const rows = await db.attachments.where('ownerId').equals(ownerId).toArray()
  return rows.filter(a => a.ownerType === ownerType).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export const addNoteFile = (pageId: string, file: File) => addFile('page', pageId, file)
export const noteFiles = (pageId: string) => filesOf(pageId, 'page')
export const addTaskFile = (taskId: string, file: File) => addFile('task', taskId, file)
export const taskFiles = (taskId: string) => filesOf(taskId, 'task')
export const dropNoteFile = removeAttachment
export const dropTaskFile = removeAttachment

/** Opens a file: the copy on the device if it is still here, otherwise a short-lived link. */
export async function openNoteFile(a: Attachment): Promise<void> {
  const href = a.blob ? URL.createObjectURL(a.blob) : await attachmentUrl(a)
  if (!href) return
  window.open(href, '_blank', 'noopener')
}

/** 12.4 MB / 980 kB, for a size a person can read. */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ك.ب`
  return `${(bytes / 1024 / 1024).toFixed(1)} م.ب`
}

/* ---------- task templates ---------- */
/** Everything a template carries, taken from a task. */
export function templateFromTask(task: Task, name: string): Omit<Template, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    name: name.trim() || task.title.trim() || 'قالب',
    title: task.title,
    description: task.description,
    priority: task.priority,
    estimateMin: task.estimateMin,
    tags: task.tags,
    subtasks: task.subtasks.map(s => s.title)
  }
}

/** Saves a task's shape as a template, or replaces the one with the same name. */
export async function saveTemplate(task: Task, name: string): Promise<Template> {
  const body = templateFromTask(task, name)
  const all = await db.templates.toArray()
  const same = all.find(t => t.name.trim() === body.name)
  const row: Template = same
    ? { ...same, ...body, updatedAt: nowISO() }
    : { id: uid(), createdAt: nowISO(), ...body }
  await db.templates.put(row)
  pushTemplate(row)
  return row
}

export async function removeTemplate(id: string): Promise<void> {
  await db.templates.delete(id)
  pushDelete('templates', id)
}

/* ---------- what happened on a board ---------- */
/** How many rows one board keeps; older ones fall off so the log cannot grow forever. */
export const ACTIVITY_KEEP = 200

export async function logBoard(entry: Omit<BoardActivity, 'id'>): Promise<void> {
  await db.activity.add({ id: uid(), ...entry })
  const mine = (await db.activity.where('projectId').equals(entry.projectId).toArray()).sort((a, b) =>
    b.at.localeCompare(a.at)
  )
  for (const old of mine.slice(ACTIVITY_KEEP)) await db.activity.delete(old.id)
}

/** A board's history, newest first. */
export async function boardActivity(projectId: string): Promise<BoardActivity[]> {
  const rows = await db.activity.where('projectId').equals(projectId).toArray()
  return rows.sort((a, b) => b.at.localeCompare(a.at))
}

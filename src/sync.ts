/* Server <-> app mapping and the offline queue.

   Local models are camelCase and carry a little more than the server knows
   (subtasks, recurrence, widgets). The rows below are the server's snake_case
   shape; anything the server has no column for is kept in the local copy and
   in settings.extra, so nothing silently disappears. */
import { cloud } from './cloud'
import {
  db, type Task, type Page, type Habit, type HabitLog, type CalEvent, type Settings, type Status,
} from './core'

type Row = Record<string, unknown>

const TASKS = 'tasks'
const NOTES = 'notes'
const EVENTS = 'calendar_events'
const HABITS = 'habits'
const LOGS = 'habit_logs'
const SETTINGS = 'settings'

/** tasks.priority is a smallint: 1 low, 2 medium, 3 high, 4 critical */
const PRIO_TO_SERVER: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 }
const PRIO_FROM_SERVER: Record<number, Task['priority']> = { 1: 'low', 2: 'medium', 3: 'high', 4: 'critical' }

/** the server's status set is todo/doing/done */
const statusToServer = (s: Status): string => (s === 'doing' ? 'doing' : s === 'done' ? 'done' : 'todo')
const statusFromServer = (s: unknown): Status => (s === 'doing' ? 'doing' : s === 'done' ? 'done' : 'todo')

const META = '\n\n<!--fwjson:'
const META_END = '-->'

/** description plus a machine-readable tail, so fields with no column still survive */
function packNotes(desc: string, extra: Record<string, unknown>): string {
  const clean = (desc || '').replace(/\n\n<!--fwjson:[\s\S]*?-->$/, '')
  return clean + META + JSON.stringify(extra) + META_END
}

function unpackNotes(notes: string): { desc: string; extra: Record<string, unknown> } {
  const i = notes.indexOf('<!--fwjson:')
  if (i < 0) return { desc: notes, extra: {} }
  const desc = notes.slice(0, i).replace(/\n+$/, '')
  const raw = notes.slice(i + '<!--fwjson:'.length).replace(/-->\s*$/, '')
  try { return { desc, extra: JSON.parse(raw) as Record<string, unknown> } } catch { return { desc, extra: {} } }
}

export function taskRow(t: Task): Row {
  return {
    id: t.id,
    title: t.title,
    notes: packNotes(t.description || '', {
      projectId: t.projectId ?? null,
      startAt: t.startAt ?? null,
      estimateMin: t.estimateMin ?? null,
      actualMin: t.actualMin ?? null,
      subtasks: t.subtasks ?? [],
      blockedBy: t.blockedBy ?? [],
      recurrence: t.recurrence ?? null,
      reminderAt: t.reminderAt ?? null,
      pinned: t.pinned ?? false,
      goalId: t.goalId ?? null,
      postponeCount: t.postponeCount ?? 0,
      rawStatus: t.status,
    }),
    status: statusToServer(t.status),
    priority: PRIO_TO_SERVER[t.priority] ?? 2,
    due_at: t.dueAt ?? null,
    completed_at: t.completedAt ?? null,
    position: t.order ?? 0,
    tags: t.tags ?? [],
    created_at: t.createdAt,
    updated_at: t.updatedAt,
    deleted_at: t.status === 'archived' ? new Date().toISOString() : null,
  }
}

export function taskFromRow(r: Row): Task {
  const { desc, extra: x } = unpackNotes(String(r.notes ?? ''))
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    description: desc,
    status: (x.rawStatus as Status) ?? statusFromServer(r.status),
    priority: PRIO_FROM_SERVER[Number(r.priority)] ?? 'medium',
    projectId: (x.projectId as string) ?? undefined,
    tags: (r.tags as string[]) ?? [],
    startAt: (x.startAt as string) ?? undefined,
    dueAt: (r.due_at as string) ?? undefined,
    estimateMin: (x.estimateMin as number) ?? undefined,
    actualMin: (x.actualMin as number) ?? undefined,
    subtasks: (x.subtasks as Task['subtasks']) ?? [],
    blockedBy: (x.blockedBy as string[]) ?? [],
    recurrence: (x.recurrence as Task['recurrence']) ?? undefined,
    reminderAt: (x.reminderAt as string) ?? undefined,
    pinned: Boolean(x.pinned),
    goalId: (x.goalId as string) ?? undefined,
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
    completedAt: (r.completed_at as string) ?? undefined,
    order: Number(r.position ?? 0),
    postponeCount: Number(x.postponeCount ?? 0),
  }
}

export function noteRow(p: Page): Row {
  return {
    id: p.id,
    title: p.title,
    // the blocks keep their types through a JSON body, plain text stays readable in the table
    body: JSON.stringify({ icon: p.icon, parentId: p.parentId ?? null, projectId: p.projectId ?? null, tags: p.tags, journalDate: p.journalDate ?? null, blocks: p.blocks }),
    color: p.tags?.[0] ?? null,
    pinned: false,
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  }
}

export function noteFromRow(r: Row): Page {
  let body: Partial<Page> = {}
  try {
    const parsed = JSON.parse(String(r.body ?? '{}'))
    if (parsed && typeof parsed === 'object') body = parsed
  } catch {
    body = { blocks: [{ id: String(r.id) + '-b1', type: 'text', text: String(r.body ?? '') }] }
  }
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    icon: (body.icon as string) ?? 'page',
    parentId: (body.parentId as string) ?? undefined,
    projectId: (body.projectId as string) ?? undefined,
    blocks: (body.blocks as Page['blocks']) ?? [],
    tags: (body.tags as string[]) ?? [],
    journalDate: (body.journalDate as string) ?? undefined,
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
  }
}

export function eventRow(e: CalEvent): Row {
  return {
    id: e.id,
    title: e.title,
    description: '',
    location: '',
    starts_at: e.startAt,
    ends_at: e.endAt,
    all_day: false,
    task_id: e.taskId ?? null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
}

export function eventFromRow(r: Row): CalEvent {
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    startAt: String(r.starts_at ?? new Date().toISOString()),
    endAt: String(r.ends_at ?? new Date().toISOString()),
    locked: false,
    taskId: (r.task_id as string) ?? undefined,
  }
}

export function habitRow(h: Habit): Row {
  return {
    id: h.id,
    title: h.name,
    icon: h.icon,
    color: null,
    target_per_week: h.targetPerWeek,
    archived: h.archived,
    created_at: h.createdAt,
    updated_at: h.createdAt,
  }
}

export function habitFromRow(r: Row): Habit {
  return {
    id: String(r.id),
    name: String(r.title ?? ''),
    icon: String(r.icon ?? 'leaf'),
    targetPerWeek: Number(r.target_per_week ?? 7),
    archived: Boolean(r.archived),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

export function habitLogRow(l: HabitLog): Row {
  return { id: l.id, habit_id: l.habitId, done_on: l.date }
}

export function habitLogFromRow(r: Row): HabitLog {
  return { id: String(r.id), habitId: String(r.habit_id), date: String(r.done_on) }
}

export function settingsRow(s: Settings): Row {
  return {
    user_id: undefined, // filled by the session on the server
    theme: s.theme,
    language: s.lang,
    notifications_enabled: s.notifications,
    reminder_time: s.workStart,
    extra: s as unknown as Row,
  }
}

/* ---------------- queue ---------------- */

interface Job { table: string; row: Row; onConflict: string }
const QKEY = 'fw.sync.queue'

const readQueue = (): Job[] => {
  try { return JSON.parse(localStorage.getItem(QKEY) || '[]') as Job[] } catch { return [] }
}
const writeQueue = (q: Job[]) => {
  try { localStorage.setItem(QKEY, JSON.stringify(q.slice(-400))) } catch { /* full or private */ }
}

export function queueSize() { return readQueue().length }

let flushing = false

async function flush() {
  if (flushing || !navigator.onLine) return
  flushing = true
  try {
    let q = readQueue()
    while (q.length) {
      const job = q[0]
      const { error } = await cloud.from(job.table).upsert(job.row, { onConflict: job.onConflict })
      if (error) {
        // a row the server refuses will never succeed: drop it so the queue cannot jam
        if (/violates|invalid|not-null|column/i.test(error.message)) { q = q.slice(1); writeQueue(q); continue }
        break
      }
      q = q.slice(1)
      writeQueue(q)
    }
  } finally {
    flushing = false
  }
}

export function enqueue(table: string, row: Row, onConflict = 'id') {
  const q = readQueue()
  // last write wins for the same row
  const key = String(row.id ?? row.user_id ?? '')
  const next = q.filter(j => !(j.table === table && String(j.row.id ?? j.row.user_id ?? '') === key))
  next.push({ table, row, onConflict })
  writeQueue(next)
  void flush()
}

export const pushTask = (t: Task) => enqueue(TASKS, taskRow(t))
export const pushNote = (p: Page) => enqueue(NOTES, noteRow(p))
export const pushEvent = (e: CalEvent) => enqueue(EVENTS, eventRow(e))
export const pushHabit = (h: Habit) => enqueue(HABITS, habitRow(h))
export const pushHabitLog = (l: HabitLog) => enqueue(LOGS, habitLogRow(l), 'habit_id,done_on')
export const pushSettings = (s: Settings) => enqueue(SETTINGS, settingsRow(s), 'user_id')

/** soft delete: the row stays for the other device to see the tombstone */
export function pushDelete(table: string, id: string) {
  enqueue(table, { id, deleted_at: new Date().toISOString() }, 'id')
}

export function startSync() {
  window.addEventListener('online', () => { void flush() })
  void flush()
}

/* ---------------- pull ---------------- */

export interface PullResult { ok: boolean; counts?: Record<string, number>; error?: string }

/** Replace the local copy with what the account holds on the server. */
export async function pullAll(): Promise<PullResult> {
  const session = (await cloud.auth.getSession()).data.session
  if (!session) return { ok: false, error: 'no-session' }
  try {
    const [tasks, notes, events, habits, logs, settings] = await Promise.all([
      cloud.from(TASKS).select('*').is('deleted_at', null),
      cloud.from(NOTES).select('*').is('deleted_at', null),
      cloud.from(EVENTS).select('*').is('deleted_at', null),
      cloud.from(HABITS).select('*'),
      cloud.from(LOGS).select('*'),
      cloud.from(SETTINGS).select('*').maybeSingle(),
    ])
    const first = [tasks, notes, events, habits, logs].find(r => r.error)
    if (first?.error) return { ok: false, error: first.error.message }

    await db.transaction('rw', [db.tasks, db.pages, db.events, db.habits, db.habitLogs, db.settings], async () => {
      if (tasks.data?.length) await db.tasks.bulkPut(tasks.data.map(taskFromRow))
      if (notes.data?.length) await db.pages.bulkPut(notes.data.map(noteFromRow))
      if (events.data?.length) await db.events.bulkPut(events.data.map(eventFromRow))
      if (habits.data?.length) await db.habits.bulkPut(habits.data.map(habitFromRow))
      if (logs.data?.length) await db.habitLogs.bulkPut(logs.data.map(habitLogFromRow))
      if (settings.data?.extra) await db.settings.put({ ...(settings.data.extra as unknown as Settings), id: 'app' })
    })

    return {
      ok: true,
      counts: {
        tasks: tasks.data?.length ?? 0,
        notes: notes.data?.length ?? 0,
        events: events.data?.length ?? 0,
        habits: habits.data?.length ?? 0,
        logs: logs.data?.length ?? 0,
      },
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'pull-failed' }
  }
}

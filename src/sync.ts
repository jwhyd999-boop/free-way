/* Server <-> app mapping and the offline queue.

   Local models are camelCase and carry a little more than the server knows
   (subtasks, recurrence, widgets). The rows below are the server's snake_case
   shape; anything the server has no column for is kept in the local copy and
   in settings.extra, so nothing silently disappears. */
import { cloud } from './cloud'
import {
  db, type Task, type Page, type Habit, type HabitLog, type CalEvent, type Settings, type Status,
  type Attachment, type Template, type Project,
} from './core'
import type { MoneyAccount, Txn, Budget, AccountKind, TxnKind, Recurring, Goal, RecurFreq } from './money'
import { bury, dropJob, jobKey, listDue, putJob, queueSize as queueCount, retryLater, type Job } from './data/sync/queue'
import { reconcile } from './data/sync/merge'

type Row = Record<string, unknown>

const TASKS = 'tasks'
const NOTES = 'notes'
const EVENTS = 'calendar_events'
const HABITS = 'habits'
const LOGS = 'habit_logs'
const SETTINGS = 'settings'
const ATTACHMENTS = 'attachments'
const TEMPLATES = 'templates'
const PROJECTS = 'projects'
const MONEY_ACC = 'money_accounts'
const MONEY_TXN = 'money_txns'
const MONEY_BUDGET = 'money_budgets'
const MONEY_RECUR = 'money_recurring'
const MONEY_GOALS = 'money_goals'
export const BUCKET = 'fw-attachments'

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
    // the server column is a 32-bit int; the local order is a millisecond stamp
    position: Math.floor((t.order ?? 0) / 1000),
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
    order: Number(r.position ?? 0) * 1000,
    postponeCount: Number(x.postponeCount ?? 0),
  }
}

export function noteRow(p: Page): Row {
  return {
    id: p.id,
    title: p.title,
    // the blocks keep their types through a JSON body, plain text stays readable in the table
    body: JSON.stringify({ icon: p.icon, parentId: p.parentId ?? null, projectId: p.projectId ?? null, tags: p.tags, journalDate: p.journalDate ?? null, blocks: p.blocks, html: p.html ?? null }),
    color: p.tags?.[0] ?? null,
    pinned: p.pinned ?? false,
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
    html: (body.html as string) ?? undefined,
    tags: (body.tags as string[]) ?? [],
    journalDate: (body.journalDate as string) ?? undefined,
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
    pinned: Boolean(r.pinned),
  }
}

export function eventRow(e: CalEvent): Row {
  return {
    id: e.id,
    title: e.title,
    // the extra shape travels in description as JSON, the same way a note carries its own
    description: JSON.stringify({
      calendarId: e.calendarId ?? null,
      recurrence: e.recurrence ?? null,
      tz: e.tz ?? null,
      color: e.color ?? null
    }),
    location: '',
    starts_at: e.startAt,
    ends_at: e.endAt,
    all_day: false,
    task_id: e.taskId ?? null,
    created_at: e.updatedAt ?? new Date().toISOString(),
    updated_at: e.updatedAt ?? new Date().toISOString(),
  }
}

export function eventFromRow(r: Row): CalEvent {
  let extra: { calendarId?: string; recurrence?: CalEvent['recurrence']; tz?: string; color?: string } = {}
  try {
    const parsed = JSON.parse(String(r.description ?? '{}'))
    if (parsed && typeof parsed === 'object') extra = parsed
  } catch {
    extra = {}
  }
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    startAt: String(r.starts_at ?? new Date().toISOString()),
    endAt: String(r.ends_at ?? new Date().toISOString()),
    locked: false,
    calendarId: extra.calendarId ?? undefined,
    recurrence: extra.recurrence ?? undefined,
    tz: extra.tz ?? undefined,
    color: extra.color ?? undefined,
    taskId: (r.task_id as string) ?? undefined,
    updatedAt: r.updated_at ? String(r.updated_at) : undefined,
  }
}

export function habitRow(h: Habit): Row {
  return {
    id: h.id,
    title: h.name,
    icon: h.icon,
    color: null,
    target_per_week: h.targetPerWeek,
    // only sent when a schedule is set, so a server without the column keeps working for everyone else
    ...(h.days && h.days.length ? { days: h.days } : {}),
    archived: h.archived,
    created_at: h.createdAt,
    updated_at: h.updatedAt ?? h.createdAt,
  }
}

export function habitFromRow(r: Row): Habit {
  return {
    id: String(r.id),
    name: String(r.title ?? ''),
    icon: String(r.icon ?? 'leaf'),
    targetPerWeek: Number(r.target_per_week ?? 7),
    days: Array.isArray(r.days) ? (r.days as unknown[]).map(Number).filter(n => n >= 0 && n <= 6) : undefined,
    archived: Boolean(r.archived),
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: r.updated_at ? String(r.updated_at) : undefined,
  }
}

export function habitLogRow(l: HabitLog): Row {
  return { id: l.id, habit_id: l.habitId, done_on: l.date }
}

export function habitLogFromRow(r: Row): HabitLog {
  return { id: String(r.id), habitId: String(r.habit_id), date: String(r.done_on) }
}

export function settingsRow(s: Settings): Row {
  // the PIN is a device secret: it locks this phone and never travels to the server
  const { pin: _pin, ...extra } = s
  return {
    theme: s.theme,
    language: s.lang,
    notifications_enabled: s.notifications,
    reminder_time: s.workStart,
    extra: extra as unknown as Row
  }
}

export function attachmentRow(a: Attachment): Row {
  return {
    id: a.id,
    task_id: a.ownerType === 'task' ? a.ownerId : null,
    note_id: a.ownerType === 'page' ? a.ownerId : null,
    filename: a.name,
    mime_type: a.mime,
    byte_size: a.size,
    storage_path: a.path ?? '',
    created_at: a.createdAt,
  }
}

export function attachmentFromRow(r: Row): Attachment {
  return {
    id: String(r.id),
    ownerType: r.note_id ? 'page' : 'task',
    ownerId: String(r.note_id ?? r.task_id ?? ''),
    name: String(r.filename ?? ''),
    mime: String(r.mime_type ?? 'application/octet-stream'),
    size: Number(r.byte_size ?? 0),
    path: String(r.storage_path ?? '') || undefined,
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: r.updated_at ? String(r.updated_at) : undefined,
  }
}

/* ---- projects: a board with its columns. The columns are jsonb because they
   are a small ordered list that only ever moves with its board. */
export function projectRow(p: Project): Row {
  return {
    id: p.id,
    name: p.name,
    emoji: p.emoji ?? '',
    color: p.color ?? '',
    description: p.description ?? '',
    columns: p.columns ?? [],
    archived: !!p.archived,
    created_at: p.createdAt,
    updated_at: (p as { updatedAt?: string }).updatedAt ?? p.createdAt,
  }
}
export function projectFromRow(r: Row): Project {
  const cols = Array.isArray(r.columns) ? (r.columns as Project['columns']) : []
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    emoji: String(r.emoji ?? ''),
    color: String(r.color ?? ''),
    description: String(r.description ?? ''),
    columns: cols,
    archived: !!r.archived,
    createdAt: String(r.created_at ?? new Date().toISOString()),
  }
}

/* ---- money: accounts, movements, budgets. Same rule as the rest: a field the
   server has no column for never gets dropped silently, and ids are the join key. */
export function moneyAccountRow(a: MoneyAccount): Row {
  return {
    id: a.id, name: a.name, kind: a.kind, start: a.start,
    created_at: a.createdAt, updated_at: a.updatedAt ?? a.createdAt
  }
}
export function moneyAccountFromRow(r: Row): MoneyAccount {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    kind: ((r.kind as AccountKind) || 'cash'),
    start: Number(r.start ?? 0),
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: r.updated_at ? String(r.updated_at) : undefined,
  }
}
export function txnRow(t: Txn): Row {
  return {
    id: t.id,
    account_id: t.accountId,
    to_account_id: t.toAccountId ?? null,
    kind: t.kind,
    amount: t.amount,
    category: t.category ?? '',
    note: t.note ?? null,
    tags: t.tags && t.tags.length ? t.tags : null,
    at: t.at,
    updated_at: t.updatedAt ?? t.at,
  }
}
export function txnFromRow(r: Row): Txn {
  return {
    id: String(r.id),
    accountId: String(r.account_id),
    toAccountId: r.to_account_id ? String(r.to_account_id) : undefined,
    kind: ((r.kind as TxnKind) || 'out'),
    amount: Number(r.amount ?? 0),
    category: String(r.category ?? ''),
    note: r.note ? String(r.note) : undefined,
    tags: Array.isArray(r.tags) ? (r.tags as string[]) : undefined,
    at: String(r.at ?? new Date().toISOString()),
    updatedAt: r.updated_at ? String(r.updated_at) : undefined,
  }
}
export function recurringRow(r: Recurring): Row {
  return {
    id: r.id,
    account_id: r.accountId,
    kind: r.kind,
    amount: r.amount,
    category: r.category,
    note: r.note ?? null,
    freq: r.freq,
    start_on: r.startOn,
    last_on: r.lastOn ?? null,
    active: r.active,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  }
}
export function recurringFromRow(r: Row): Recurring {
  return {
    id: String(r.id),
    accountId: String(r.account_id),
    kind: r.kind === 'in' ? 'in' : 'out',
    amount: Number(r.amount ?? 0),
    category: String(r.category ?? ''),
    note: r.note ? String(r.note) : undefined,
    freq: (['daily', 'weekly', 'monthly'].includes(String(r.freq)) ? r.freq : 'monthly') as RecurFreq,
    startOn: String(r.start_on ?? '').slice(0, 10),
    lastOn: r.last_on ? String(r.last_on).slice(0, 10) : undefined,
    active: r.active !== false,
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? r.created_at ?? new Date().toISOString()),
  }
}
export function goalRow(g: Goal): Row {
  return {
    id: g.id,
    name: g.name,
    target: g.target,
    account_id: g.accountId,
    deadline: g.deadline ?? null,
    created_at: g.createdAt,
    updated_at: g.updatedAt,
  }
}
export function goalFromRow(r: Row): Goal {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    target: Number(r.target ?? 0),
    accountId: String(r.account_id),
    deadline: r.deadline ? String(r.deadline).slice(0, 10) : undefined,
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? r.created_at ?? new Date().toISOString()),
  }
}
export function budgetRow(b: Budget): Row {
  return { id: b.category, category: b.category, amount: b.amount, updated_at: b.updatedAt ?? new Date().toISOString() }
}
export function budgetFromRow(r: Row): Budget {
  return {
    category: String(r.category ?? r.id),
    amount: Number(r.amount ?? 0),
    updatedAt: r.updated_at ? String(r.updated_at) : undefined
  }
}

export function templateRow(tp: Template): Row {
  return {
    id: tp.id,
    title: tp.name,
    priority: PRIO_TO_SERVER[tp.priority] ?? 2,
    estimate_min: tp.estimateMin ?? null,
    tags: tp.tags ?? [],
    // the server keeps one title per template, so the task body travels in steps
    steps: { title: tp.title, description: tp.description, subtasks: tp.subtasks ?? [] },
    created_at: tp.createdAt,
    updated_at: tp.updatedAt ?? tp.createdAt,
  }
}

export function templateFromRow(r: Row): Template {
  const steps = (r.steps ?? {}) as { title?: string; description?: string; subtasks?: string[] }
  return {
    id: String(r.id),
    name: String(r.title ?? ''),
    title: steps.title ?? String(r.title ?? ''),
    description: steps.description ?? '',
    priority: PRIO_FROM_SERVER[Number(r.priority)] ?? 'medium',
    estimateMin: r.estimate_min == null ? undefined : Number(r.estimate_min),
    tags: (r.tags as string[]) ?? [],
    subtasks: steps.subtasks ?? [],
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
  }
}

/* ---------------- queue ---------------- */

/* The outbox lives in Dexie (store `syncQueue`), not in localStorage: no size
   cap, survives a kill, remembers its attempts, and a row the server refuses is
   buried with its reason instead of being dropped in silence. */

export async function queueSize(): Promise<number> {
  return queueCount()
}

let flushing = false

export type PushVerdict = 'retry' | 'bury' | 'rotate'

/**
 * What a refused push means. Auth and permission errors are retryable: the
 * session may simply be signed out or expired, and burying the row would
 * lose a movement the user made while offline. Only a row the server can
 * never accept (bad shape, constraint) is buried.
 */
export function classifyPushError(message: string): PushVerdict {
  if (/foreign key/i.test(message)) return 'rotate'
  if (/jwt|permission|policy|denied|unauthorized|not authenticated|row-level security/i.test(message)) return 'retry'
  if (/violates|invalid|not-null|column|check constraint|value too long/i.test(message)) return 'bury'
  return 'retry'
}

/** Push whatever is due now. Safe to call from a button: it is a no-op while a flush runs. */
export async function flush() {
  if (flushing || !navigator.onLine) return
  flushing = true
  try {
    // no session, no push: the queue waits for sign-in instead of being
    // refused by RLS and buried. Rows are never dropped for being early.
    const session = (await cloud.auth.getSession().catch(() => null))?.data.session
    if (!session) return
    // a write that lands while this loop runs enqueues and calls flush(), which
    // returns early because we are busy: keep going until the queue is empty
    for (let pass = 0; pass < 5; pass++) {
      const due = await listDue()
      if (!due.length) break
      const rotated = new Set<string>()
      for (const job of due) {
        const { error } = await cloud.from(job.table).upsert(job.row, { onConflict: job.onConflict })
        if (error) {
          const verdict = classifyPushError(error.message)
          // a child row can arrive before its parent: leave it due and let the
          // parent go first in the next pass
          if (verdict === 'rotate' && !rotated.has(job.key)) {
            rotated.add(job.key)
            continue
          }
          if (verdict === 'bury') {
            await bury(job, error.message)
            continue
          }
          // network, auth or a parent that never arrived: back off and keep it
          await retryLater(job, error.message)
          continue
        }
        await dropJob(job.key)
      }
    }
    if (await queueCount()) setTimeout(() => { void flush() }, 8000)
  } finally {
    flushing = false
  }
}

export function enqueue(table: string, row: Row, onConflict = 'id') {
  const job: Job = { key: jobKey(table, row), table, row, onConflict, attempts: 0, nextTry: 0 }
  void putJob(job).then(() => flush())
}

export const pushTask = (t: Task) => enqueue(TASKS, taskRow(t))
export const pushNote = (p: Page) => enqueue(NOTES, noteRow(p))
export const pushEvent = (e: CalEvent) => enqueue(EVENTS, eventRow(e))
export const pushHabit = (h: Habit) => enqueue(HABITS, habitRow(h))
export const pushHabitLog = (l: HabitLog) => enqueue(LOGS, habitLogRow(l), 'habit_id,done_on')
export const pushSettings = (s: Settings) => enqueue(SETTINGS, settingsRow(s), 'user_id')
export const pushTemplate = (tp: Template) => enqueue(TEMPLATES, templateRow(tp))
export const pushProject = (p: Project) => enqueue(PROJECTS, projectRow(p))
export const pushMoneyAccount = (a: MoneyAccount) => enqueue(MONEY_ACC, moneyAccountRow(a))
export const pushTxn = (t: Txn) => enqueue(MONEY_TXN, txnRow(t))
export const pushRecurring = (r: Recurring) => enqueue(MONEY_RECUR, recurringRow(r))
export const pushGoal = (g: Goal) => enqueue(MONEY_GOALS, goalRow(g))
export const pushBudget = (b: Budget) => enqueue(MONEY_BUDGET, budgetRow(b), 'user_id,id')

/** soft delete: the row stays for the other device to see the tombstone */
export function pushDelete(table: string, id: string, onConflict = 'id') {
  enqueue(table, { id, deleted_at: new Date().toISOString() }, onConflict)
}

/* ---------------- files ---------------- */

const currentUserId = async (): Promise<string | null> => {
  const s = (await cloud.auth.getSession()).data.session
  return s?.user?.id ?? null
}

/** Bytes go to the bucket first, then the row. A failed upload keeps the file on the device. */
export async function uploadAttachment(a: Attachment): Promise<string | null> {
  if (a.path) return a.path
  if (!a.blob) return null
  const userId = await currentUserId()
  if (!userId) return null
  const safe = a.name.replace(/[^\w.\-]+/g, '_')
  const path = `${userId}/${crypto.randomUUID()}-${safe}`
  const up = await cloud.storage.from(BUCKET).upload(path, a.blob, { contentType: a.mime, upsert: false })
  if (up.error) return null
  await db.attachments.update(a.id, { path })
  enqueue(ATTACHMENTS, attachmentRow({ ...a, path }))
  return path
}

/** A link to the file that works for an hour, for a file that already reached the bucket. */
export async function attachmentUrl(a: Attachment): Promise<string | null> {
  if (!a.path) return null
  const signed = await cloud.storage.from(BUCKET).createSignedUrl(a.path, 3600)
  return signed.data?.signedUrl ?? null
}

/** The file goes before the row: a cascade drops rows and would leave the bytes orphaned. */
export async function removeAttachment(a: Attachment): Promise<void> {
  if (a.path) await cloud.storage.from(BUCKET).remove([a.path]).catch(() => {})
  await db.attachments.delete(a.id)
  if (a.path) pushDelete(ATTACHMENTS, a.id)
}

/** Deleting a task or a note takes its files with it. */
export async function purgeAttachmentsFor(ownerId: string): Promise<void> {
  const rows = await db.attachments.where('ownerId').equals(ownerId).toArray()
  for (const a of rows) await removeAttachment(a)
}

/** Erase every row this user has on the server.

    Every synced table carries deleted_at, so erase writes tombstones: a hard
    delete would be invisible to the other device's incremental pull, which
    would then push the rows straight back. Paged, because a select caps at
    1000 rows and an erase that stops there is not an erase. */
export async function wipeRemote(): Promise<void> {
  const tables: [string, string][] = [
    [TASKS, 'id'], [NOTES, 'id'], [EVENTS, 'id'], [ATTACHMENTS, 'id'],
    [HABITS, 'id'], [LOGS, 'id'], [TEMPLATES, 'id'], [PROJECTS, 'id'],
    [MONEY_ACC, 'id'], [MONEY_TXN, 'id'], [MONEY_BUDGET, 'user_id,id'],
    [MONEY_RECUR, 'id'], [MONEY_GOALS, 'id']
  ]
  for (const [table, onConflict] of tables) {
    for (let round = 0; round < 100; round++) {
      const { data, error } = await cloud.from(table).select('id').is('deleted_at', null).limit(500)
      if (error) {
        // a table this server does not have yet holds nothing to erase
        if (/does not exist|schema cache/i.test(error.message)) break
        throw new Error(error.message)
      }
      const ids = (data ?? []).map(r => String((r as { id: string }).id))
      if (!ids.length) break
      ids.forEach(id => pushDelete(table, id, onConflict))
      await flush()
    }
  }
}

export async function signedUrl(path: string): Promise<string | null> {
  const r = await cloud.storage.from(BUCKET).createSignedUrl(path, 3600)
  return r.error ? null : (r.data?.signedUrl ?? null)
}

let started = false

export function startSync() {
  if (started) return
  started = true
  window.addEventListener('online', () => { void flush() })
  void flush()
}

/* ---------------- pull ---------------- */

export interface PullResult { ok: boolean; counts?: Record<string, number>; error?: string }

/** Replace the local copy with what the account holds on the server. */
/* ---------------- incremental pull ---------------- */

const WATERMARK = 'lastPull'

async function getWatermark(): Promise<string | null> {
  try {
    const row = await db.syncMeta.get(WATERMARK)
    return row?.value ?? null
  } catch {
    return null
  }
}

async function setWatermark(iso: string): Promise<void> {
  await db.syncMeta.put({ key: WATERMARK, value: iso })
}

/** Start the next pull a minute before the newest row we saw, so nothing slips through. */
const overlap = (iso: string): string => new Date(Date.parse(iso) - 60_000).toISOString()

export async function pullAll(): Promise<PullResult> {
  const session = (await cloud.auth.getSession()).data.session
  if (!session) return { ok: false, error: 'no-session' }
  try {
    // Only what changed since the last pull, tombstones included: a row deleted
    // on another device has to come down so it can be deleted here too.
    const since = await getWatermark()
    /**
     * Every changed row, paged. PostgREST caps a response at 1000 rows, and a
     * capped pull that still advances the watermark loses the rest forever.
     */
    const changed = async (table: string): Promise<{ data: Row[]; error: { message: string; code?: string } | null }> => {
      const rows: Row[] = []
      const PAGE = 1000
      for (let from = 0; ; from += PAGE) {
        let q = cloud.from(table).select('*').order('updated_at', { ascending: true }).range(from, from + PAGE - 1)
        if (since) q = q.gte('updated_at', since)
        const res = await q
        if (res.error) return { data: rows, error: res.error }
        const page = (res.data ?? []) as Row[]
        rows.push(...page)
        if (page.length < PAGE) return { data: rows, error: null }
      }
    }
    /**
     * A table that has not been deployed yet must not stop the whole pull: an
     * older server would then block every other table too. It is skipped, and
     * the app keeps working on what is already on the device.
     */
    let skippedTable = false
    const optional = async (table: string) => {
      const res = await changed(table)
      if (!res.error) return res
      const code = String(res.error.code ?? '')
      const missing =
        code === 'PGRST205' || code === '42P01' || /does not exist|schema cache/i.test(res.error.message)
      if (!missing) return res
      console.warn(`[sync] ${table} is not on the server yet; skipped this pull`)
      skippedTable = true
      return { data: [] as Row[], error: null }
    }

    const [tasks, notes, events, habits, logs, settings, files, tpls, projs, mAcc, mTxn, mBud, mRec, mGoal] = await Promise.all([
      changed(TASKS),
      changed(NOTES),
      changed(EVENTS),
      changed(HABITS),
      changed(LOGS),
      cloud.from(SETTINGS).select('*').maybeSingle(),
      changed(ATTACHMENTS),
      changed(TEMPLATES),
      optional(PROJECTS),
      changed(MONEY_ACC),
      changed(MONEY_TXN),
      changed(MONEY_BUDGET),
      optional(MONEY_RECUR),
      optional(MONEY_GOALS),
    ])
    const first = [tasks, notes, events, habits, logs, files, tpls, projs, mAcc, mTxn, mBud, mRec, mGoal].find(r => r.error)
    if (first?.error) return { ok: false, error: first.error.message }

    const now = new Date()

    await db.transaction('rw', [db.tasks, db.pages, db.events, db.habits, db.habitLogs, db.settings, db.attachments, db.templates, db.projects], async () => {
      if (tasks.data?.length) {
        const m = reconcile(await db.tasks.toArray(), tasks.data, taskFromRow, r => r.id, r => r.updatedAt, now)
        await db.tasks.bulkPut(m.writes)
        if (m.deletes.length) await db.tasks.bulkDelete(m.deletes)
      }
      if (notes.data?.length) {
        const m = reconcile(await db.pages.toArray(), notes.data, noteFromRow, r => r.id, r => r.updatedAt, now)
        await db.pages.bulkPut(m.writes)
        if (m.deletes.length) await db.pages.bulkDelete(m.deletes)
      }
      if (events.data?.length) {
        const m = reconcile(await db.events.toArray(), events.data, eventFromRow, r => r.id, r => r.updatedAt, now)
        await db.events.bulkPut(m.writes)
        if (m.deletes.length) await db.events.bulkDelete(m.deletes)
      }
      if (habits.data?.length) {
        const m = reconcile(await db.habits.toArray(), habits.data, habitFromRow, r => r.id, r => r.updatedAt, now)
        await db.habits.bulkPut(m.writes)
        if (m.deletes.length) await db.habits.bulkDelete(m.deletes)
      }
      if (logs.data?.length) {
        const m = reconcile(
          await db.habitLogs.toArray(), logs.data, habitLogFromRow, r => r.id, () => undefined, now,
          raw => (raw.updated_at ? String(raw.updated_at) : undefined)
        )
        await db.habitLogs.bulkPut(m.writes)
        if (m.deletes.length) await db.habitLogs.bulkDelete(m.deletes)
      }
      if (settings.data?.extra) {
        // keep the PIN that belongs to this device: a pull must never unlock
        // the phone, and a partial server copy must not drop local fields
        const local = await db.settings.get('app')
        const { pin: _serverPin, ...extra } = settings.data.extra as unknown as Settings
        await db.settings.put({ ...(local ?? {}), ...extra, pin: local?.pin, id: 'app' } as Settings)
      }
      // rows come down without bytes; the file itself is fetched with a signed link when opened
      if (files.data?.length) {
        const m = reconcile(await db.attachments.toArray(), files.data, attachmentFromRow, r => r.id, r => r.updatedAt, now)
        await db.attachments.bulkPut(m.writes)
        if (m.deletes.length) await db.attachments.bulkDelete(m.deletes)
      }
      if (tpls.data?.length) {
        const m = reconcile(await db.templates.toArray(), tpls.data, templateFromRow, r => r.id, r => r.updatedAt, now)
        await db.templates.bulkPut(m.writes)
        if (m.deletes.length) await db.templates.bulkDelete(m.deletes)
      }
      // a board that changed on another device comes down with its columns
      if (projs.data?.length) {
        const m = reconcile(
          await db.projects.toArray(), projs.data, projectFromRow, r => r.id, () => undefined, now,
          raw => (raw.updated_at ? String(raw.updated_at) : undefined)
        )
        await db.projects.bulkPut(m.writes)
        if (m.deletes.length) await db.projects.bulkDelete(m.deletes)
      }
    })

    // money lives in its own local database, so it is written outside the core transaction
    const { moneyDb } = await import('./money')
    if (mAcc.data?.length) {
      const m = reconcile(
        await moneyDb.accounts.toArray(), mAcc.data, moneyAccountFromRow, r => r.id,
        r => r.updatedAt ?? r.createdAt, now
      )
      await moneyDb.accounts.bulkPut(m.writes)
      if (m.deletes.length) await moneyDb.accounts.bulkDelete(m.deletes)
    }
    // a movement or budget deleted on another device comes down as a
    // tombstone: writing it back as a live row would resurrect deleted money
    if (mTxn.data?.length) {
      const m = reconcile(
        await moneyDb.txns.toArray(), mTxn.data, txnFromRow, r => r.id,
        r => r.updatedAt ?? r.at, now
      )
      await moneyDb.txns.bulkPut(m.writes)
      if (m.deletes.length) await moneyDb.txns.bulkDelete(m.deletes)
    }
    if (mBud.data?.length) {
      const m = reconcile(
        await moneyDb.budgets.toArray(), mBud.data, budgetFromRow, r => r.category,
        r => r.updatedAt, now
      )
      await moneyDb.budgets.bulkPut(m.writes)
      if (m.deletes.length) await moneyDb.budgets.bulkDelete(m.deletes)
    }
    if (mRec.data?.length) {
      const m = reconcile(await moneyDb.recurring.toArray(), mRec.data, recurringFromRow, r => r.id, r => r.updatedAt, now)
      await moneyDb.recurring.bulkPut(m.writes)
      if (m.deletes.length) await moneyDb.recurring.bulkDelete(m.deletes)
    }
    if (mGoal.data?.length) {
      const m = reconcile(await moneyDb.goals.toArray(), mGoal.data, goalFromRow, r => r.id, r => r.updatedAt, now)
      await moneyDb.goals.bulkPut(m.writes)
      if (m.deletes.length) await moneyDb.goals.bulkDelete(m.deletes)
    }

    const newest = [tasks, notes, events, habits, logs, files, tpls, projs, mAcc, mTxn, mBud, mRec, mGoal]
      .flatMap(r => ((r.data ?? []) as Row[]).map(row => String(row.updated_at ?? '')))
      .filter(Boolean)
      .sort()
      .pop()
    // a skipped (not-yet-deployed) table keeps the watermark where it was,
    // so its rows are still pulled once the table exists
    if (newest && !skippedTable) await setWatermark(overlap(newest))

    return {
      ok: true,
      counts: {
        tasks: tasks.data?.length ?? 0,
        notes: notes.data?.length ?? 0,
        events: events.data?.length ?? 0,
        habits: habits.data?.length ?? 0,
        logs: logs.data?.length ?? 0,
        attachments: files.data?.length ?? 0,
        templates: tpls.data?.length ?? 0,
        projects: projs.data?.length ?? 0,
        accounts: mAcc.data?.length ?? 0,
        txns: mTxn.data?.length ?? 0,
        budgets: mBud.data?.length ?? 0,
        recurring: mRec.data?.length ?? 0,
        goals: mGoal.data?.length ?? 0,
      },
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'pull-failed' }
  }
}

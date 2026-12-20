/* ============================================================
   FREE WAY — the backup file, validated
   A backup is a file from outside the app: it can be old, hand
   edited, or written by someone who wants to put rows into the
   database that the app never wrote. So nothing is trusted until
   zod has parsed it, and the parse result — not the file — is
   what reaches Dexie.
   ============================================================ */
import { z } from 'zod'

/** A backup of a real account fits far inside these; anything bigger is not ours. */
export const LIMITS = {
  rows: 20_000,
  text: 20_000,
  tags: 50
}

const text = (max = LIMITS.text) => z.string().max(max)
const id = z.string().min(1).max(120)
const stamp = z.string().max(40)
const tags = z.array(text(80)).max(LIMITS.tags)

const status = z.enum(['inbox', 'todo', 'doing', 'waiting', 'done', 'archived'])
const priority = z.enum(['critical', 'high', 'medium', 'low'])

export const taskSchema = z.object({
  id,
  title: text(2000),
  description: text().optional().default(''),
  status,
  priority,
  projectId: id.optional(),
  tags: tags.optional().default([]),
  startAt: stamp.optional(),
  dueAt: stamp.optional(),
  estimateMin: z.number().finite().min(0).max(100_000).optional(),
  actualMin: z.number().finite().min(0).max(100_000).optional(),
  subtasks: z
    .array(z.object({ id, title: text(500), done: z.boolean() }))
    .max(500)
    .optional()
    .default([]),
  blockedBy: z.array(id).max(200).optional().default([]),
  recurrence: z
    .object({
      freq: z.enum(['daily', 'weekly', 'monthly', 'custom']),
      interval: z.number().int().min(1).max(365),
      weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
      until: stamp.optional()
    })
    .optional(),
  reminderAt: stamp.optional(),
  pinned: z.boolean().optional(),
  goalId: id.optional(),
  createdAt: stamp,
  updatedAt: stamp,
  completedAt: stamp.optional(),
  order: z.number().finite().optional().default(0),
  postponeCount: z.number().int().min(0).max(10_000).optional().default(0)
})

export const projectSchema = z.object({
  id,
  name: text(500),
  emoji: text(16).optional().default(''),
  color: text(40).optional().default(''),
  description: text().optional().default(''),
  columns: z
    .array(z.object({ id, title: text(200), status, limit: z.number().int().min(0).max(10000).optional() }))
    .max(40)
    .optional()
    .default([]),
  archived: z.boolean().optional().default(false),
  createdAt: stamp
})

export const pageSchema = z.object({
  id,
  title: text(2000).optional().default(''),
  icon: text(16).optional().default(''),
  parentId: id.optional(),
  projectId: id.optional(),
  blocks: z.array(z.record(z.string(), z.unknown())).max(5000).optional().default([]),
  html: text().optional(),
  tags: tags.optional().default([]),
  journalDate: z.string().max(10).optional(),
  pinned: z.boolean().optional(),
  createdAt: stamp,
  updatedAt: stamp
})

export const habitSchema = z.object({
  id,
  name: text(500),
  icon: text(40).optional().default('heart'),
  targetPerWeek: z.number().int().min(1).max(7).optional().default(7),
  days: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  archived: z.boolean().optional().default(false),
  createdAt: stamp,
  updatedAt: stamp.optional()
})

export const habitLogSchema = z.object({
  id,
  habitId: id,
  date: z.string().max(40)
})

export const sessionSchema = z.object({
  id,
  taskId: id.optional(),
  startedAt: stamp,
  endedAt: stamp,
  minutes: z.number().finite().min(0).max(24 * 60),
  mode: z.enum(['focus', 'break'])
})

export const eventSchema = z.object({
  id,
  title: text(2000),
  startAt: stamp,
  endAt: stamp,
  locked: z.boolean().optional().default(false),
  color: text(40).optional(),
  taskId: id.optional(),
  notes: text().optional(),
  allDay: z.boolean().optional(),
  calendarId: id.optional(),
  recurrence: z
    .object({
      freq: z.enum(['daily', 'weekly', 'monthly', 'custom']),
      interval: z.number().int().min(1).max(365),
      weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
      until: stamp.optional()
    })
    .optional(),
  tz: text(80).optional(),
  updatedAt: stamp.optional()
})

const bool = z.boolean().optional()
const timeOfDay = z.string().regex(/^\d{1,2}:\d{2}$/).optional()

export const settingsSchema = z.object({
  id: z.literal('app').optional(),
  lang: z.enum(['ar', 'en']).optional(),
  theme: z.enum(['light', 'dark', 'sand', 'sage', 'ocean', 'rose', 'graphite', 'midnight']).optional(),
  themeChosen: bool,
  offerSeen: bool,
  offerSkips: z.number().int().min(0).max(1000).optional(),
  offerClaimed: bool,
  accent: z.string().max(40).optional(),
  weekStart: z.union([z.literal(0), z.literal(6)]).optional(),
  workStart: timeOfDay,
  workEnd: timeOfDay,
  reminderLead: z.string().max(20).optional(),
  notifications: bool,
  notifTasks: bool,
  notifEvents: bool,
  notifFocus: bool,
  notifHabits: bool,
  autoPlan: bool,
  weights: z
    .object({
      urgency: z.number().finite().min(0).max(1000),
      importance: z.number().finite().min(0).max(1000),
      time: z.number().finite().min(0).max(1000),
      goal: z.number().finite().min(0).max(1000),
      context: z.number().finite().min(0).max(1000)
    })
    .optional(),
  widgets: z.array(z.object({ id: text(60), hidden: z.boolean() })).max(50).optional(),
  focusPreset: z.enum(['25/5', '50/10', 'custom']).optional(),
  focusMinutes: z.number().int().min(1).max(240).optional(),
  breakMinutes: z.number().int().min(1).max(120).optional(),
  dailyFocusTarget: z.number().int().min(0).max(1440).optional(),
  calendars: z
    .array(z.object({ id: text(60), name: text(200), color: text(40) }))
    .max(50)
    .optional(),
  hiddenCalendars: z.array(text(60)).max(50).optional(),
  boardTemplates: z
    .array(
      z.object({
        id,
        name: text(500),
        columns: z.array(z.object({ id, title: text(200), status })).max(40)
      })
    )
    .max(100)
    .optional(),
  // accepted so an old file still parses; restore never writes it back
  pin: z.string().max(300).optional()
})

/* ---- money: the backup is "everything the app holds", money included ---- */
const amount = z.number().finite().min(-1e12).max(1e12)
const positiveAmount = z.number().finite().positive().max(1e12)

export const moneyAccountSchema = z.object({
  id,
  name: text(500),
  kind: z.enum(['cash', 'bank', 'wallet']),
  start: amount,
  createdAt: stamp,
  updatedAt: stamp.optional()
})

export const txnSchema = z.object({
  id,
  accountId: id,
  toAccountId: id.optional(),
  kind: z.enum(['in', 'out', 'move']),
  amount: positiveAmount,
  category: text(200),
  note: text(2000).optional(),
  tags: tags.optional(),
  at: stamp,
  updatedAt: stamp.optional()
})

export const budgetSchema = z.object({
  category: text(200).min(1),
  amount: positiveAmount,
  updatedAt: stamp.optional()
})

export const recurringSchema = z.object({
  id,
  accountId: id,
  kind: z.enum(['in', 'out']),
  amount: positiveAmount,
  category: text(200),
  note: text(2000).optional(),
  freq: z.enum(['daily', 'weekly', 'monthly']),
  startOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lastOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  active: z.boolean(),
  createdAt: stamp,
  updatedAt: stamp
})

export const moneyGoalSchema = z.object({
  id,
  name: text(500),
  target: positiveAmount,
  accountId: id,
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  createdAt: stamp,
  updatedAt: stamp
})

export const templateSchema = z.object({
  id,
  name: text(500),
  title: text(2000),
  description: text().optional().default(''),
  priority,
  estimateMin: z.number().finite().min(0).max(100_000).optional(),
  tags: tags.optional().default([]),
  subtasks: z.array(text(500)).max(500).optional().default([]),
  createdAt: stamp,
  updatedAt: stamp.optional()
})

export const attachmentSchema = z.object({
  id,
  ownerType: z.enum(['task', 'page']),
  ownerId: id,
  name: text(1000),
  mime: text(200),
  size: z.number().finite().min(0).max(1e12),
  path: text(2000).optional(),
  createdAt: stamp,
  updatedAt: stamp.optional()
})

export const goalSchema = z.object({
  id,
  title: text(2000),
  description: text().optional().default(''),
  dueAt: stamp.optional(),
  taskIds: z.array(id).max(1000).optional().default([]),
  milestones: z
    .array(z.object({ id, title: text(500), done: z.boolean() }))
    .max(500)
    .optional()
    .default([]),
  createdAt: stamp
})

export const viewSchema = z.object({
  id,
  name: text(500),
  type: z.enum(['table', 'board', 'list', 'calendar']),
  filters: z
    .object({
      status: z.array(status).max(6).optional(),
      priority: z.array(priority).max(4).optional(),
      projectId: id.optional(),
      tag: text(200).optional(),
      search: text(500).optional()
    })
    .optional()
    .default({}),
  sort: z.enum(['priority', 'due', 'created', 'title']),
  groupBy: z.enum(['none', 'status', 'priority', 'project'])
})

/**
 * Every table is optional and stays absent when the file does not carry it:
 * restoring an old backup must not wipe tables the file never knew about
 * (money, above all). Presence in the file is what gets replaced.
 */
export const backupSchema = z.object({
  version: z.number().int().min(1).max(99).optional(),
  exportedAt: stamp.optional(),
  tasks: z.array(taskSchema).max(LIMITS.rows).optional(),
  projects: z.array(projectSchema).max(LIMITS.rows).optional(),
  pages: z.array(pageSchema).max(LIMITS.rows).optional(),
  habits: z.array(habitSchema).max(LIMITS.rows).optional(),
  habitLogs: z.array(habitLogSchema).max(LIMITS.rows).optional(),
  sessions: z.array(sessionSchema).max(LIMITS.rows).optional(),
  events: z.array(eventSchema).max(LIMITS.rows).optional(),
  settings: settingsSchema.optional(),
  goals: z.array(goalSchema).max(LIMITS.rows).optional(),
  views: z.array(viewSchema).max(LIMITS.rows).optional(),
  attachments: z.array(attachmentSchema).max(LIMITS.rows).optional(),
  templates: z.array(templateSchema).max(LIMITS.rows).optional(),
  moneyAccounts: z.array(moneyAccountSchema).max(LIMITS.rows).optional(),
  moneyTxns: z.array(txnSchema).max(LIMITS.rows).optional(),
  moneyBudgets: z.array(budgetSchema).max(LIMITS.rows).optional(),
  moneyRecurring: z.array(recurringSchema).max(LIMITS.rows).optional(),
  moneyGoals: z.array(moneyGoalSchema).max(LIMITS.rows).optional()
})

export type Backup = z.infer<typeof backupSchema>

export interface BackupResult {
  ok: boolean
  data?: Backup
  /** one line per problem, ready to show */
  errors: string[]
  /** tables in the file this version does not restore */
  ignored: string[]
  /** rows the file carried, per table */
  counts: Record<string, number>
}

const LABEL: Record<string, string> = {
  tasks: 'المهام',
  projects: 'المشاريع',
  pages: 'المعرفة',
  habits: 'العادات',
  habitLogs: 'سجل العادات',
  sessions: 'جلسات التركيز',
  events: 'المواعيد',
  settings: 'الإعدادات',
  goals: 'الأهداف',
  views: 'العروض',
  attachments: 'المرفقات',
  templates: 'القوالب',
  moneyAccounts: 'حسابات الفلوس',
  moneyTxns: 'حركات الفلوس',
  moneyBudgets: 'الميزانيات',
  moneyRecurring: 'الحركات المتكررة',
  moneyGoals: 'أهداف الادخار'
}

const KNOWN = Object.keys(LABEL)
/** the envelope keys: a file's own header, not a table */
const ENVELOPE = ['version', 'exportedAt']

/** Parse and validate the text of a backup file. Never throws. */
export function parseBackup(raw: string): BackupResult {
  const errors: string[] = []
  const ignored: string[] = []
  const counts: Record<string, number> = {}

  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return { ok: false, errors: ['الملف مش JSON سليم.'], ignored, counts }
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return { ok: false, errors: ['الملف مش نسخة احتياطية.'], ignored, counts }
  }

  const seen = Object.keys(json as Record<string, unknown>)
  for (const key of seen) if (!KNOWN.includes(key) && !ENVELOPE.includes(key)) ignored.push(key)

  const parsed = backupSchema.safeParse(json)
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 8)) {
      const table = String(issue.path[0] ?? '')
      const row = issue.path[1]
      const where = LABEL[table] ? `${LABEL[table]}${typeof row === 'number' ? ` · صف ${row + 1}` : ''}` : 'الملف'
      errors.push(`${where}: ${issue.message}`)
    }
    if (parsed.error.issues.length > 8) errors.push(`وفيه ${parsed.error.issues.length - 8} مشكلة كمان.`)
    return { ok: false, errors, ignored, counts }
  }

  const data = parsed.data
  // duplicate ids would silently overwrite each other on restore
  for (const key of KNOWN) {
    const rows = (data as Record<string, unknown>)[key]
    if (!Array.isArray(rows)) continue
    const seenIds = new Set<string>()
    for (const row of rows as Record<string, unknown>[]) {
      const rowId = String(row.id ?? row.category ?? '')
      if (!rowId) continue
      if (seenIds.has(rowId)) {
        return { ok: false, errors: [`${LABEL[key] ?? key}: فيه صف مكرر بنفس المعرف.`], ignored, counts }
      }
      seenIds.add(rowId)
    }
  }
  for (const key of KNOWN) {
    const value = (data as Record<string, unknown>)[key]
    if (Array.isArray(value)) counts[key] = value.length
  }

  return { ok: true, data, errors, ignored, counts }
}

/** A short Arabic sentence for what the file holds, or an empty string. */
export function describeBackup(result: BackupResult): string {
  if (!result.ok) return ''
  const parts = Object.entries(result.counts)
    .filter(([, n]) => n > 0)
    .map(([key, n]) => `${n} ${LABEL[key] ?? key}`)
  return parts.length ? parts.join(' · ') : 'الملف فاضي.'
}

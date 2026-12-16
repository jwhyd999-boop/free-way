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
    .array(z.object({ id, title: text(200), status }))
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
  allDay: z.boolean().optional()
})

export const settingsSchema = z.object({
  lang: z.enum(['ar', 'en']).optional(),
  theme: z.string().max(40).optional(),
  focusMinutes: z.number().int().min(1).max(240).optional(),
  breakMinutes: z.number().int().min(1).max(120).optional(),
  dailyFocusTarget: z.number().int().min(0).max(1440).optional(),
  pin: z.string().max(300).optional()
})

/** Rows we do not model yet still have to be rows: an id and nothing huge. */
const looseRow = z.record(z.string(), z.unknown())

export const backupSchema = z.object({
  version: z.number().int().min(1).max(99).optional(),
  exportedAt: stamp.optional(),
  tasks: z.array(taskSchema).max(LIMITS.rows).optional().default([]),
  projects: z.array(projectSchema).max(LIMITS.rows).optional().default([]),
  pages: z.array(pageSchema).max(LIMITS.rows).optional().default([]),
  habits: z.array(habitSchema).max(LIMITS.rows).optional().default([]),
  habitLogs: z.array(habitLogSchema).max(LIMITS.rows).optional().default([]),
  sessions: z.array(sessionSchema).max(LIMITS.rows).optional().default([]),
  events: z.array(eventSchema).max(LIMITS.rows).optional().default([]),
  settings: settingsSchema.optional(),
  goals: z.array(looseRow).max(LIMITS.rows).optional().default([]),
  views: z.array(looseRow).max(LIMITS.rows).optional().default([]),
  attachments: z.array(looseRow).max(LIMITS.rows).optional().default([]),
  templates: z.array(looseRow).max(LIMITS.rows).optional().default([])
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
  templates: 'القوالب'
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

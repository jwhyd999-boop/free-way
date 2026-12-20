/* ============================================================
   FREE WAY — task list selectors
   Pure functions: filtering, grouping, sorting and the one-line
   meta a row shows. `now` is always passed in.
   ============================================================ */
import { ymd, type Recurrence, type Task } from '../../core'
import { normalize, queryTokens } from '../search/selectors'

export type TaskFilter = 'all' | 'today' | 'overdue' | 'high' | 'done'

export const FILTERS: { key: TaskFilter; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'today', label: 'النهاردة' },
  { key: 'overdue', label: 'متأخر' },
  { key: 'high', label: 'مهم' },
  { key: 'done', label: 'خلصوا' }
]

export const PRIORITY_LABEL: Record<Task['priority'], string> = {
  critical: 'حرجة',
  high: 'عالية',
  medium: 'متوسطة',
  low: 'منخفضة'
}

const RANK: Record<Task['priority'], number> = { critical: 0, high: 1, medium: 2, low: 3 }

/** The local calendar day an instant falls on; a bare date stays itself. */
export const localDay = (iso?: string): string | undefined => {
  if (!iso) return undefined
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? undefined : ymd(d)
}

const dueDay = (t: Task) => localDay(t.dueAt)
const startDay = (t: Task) => localDay(t.startAt)
const isOpen = (t: Task) => t.status !== 'done' && t.status !== 'archived'

const dayDiff = (day: string, now: Date): number => {
  const [y, m, d] = day.split('-').map(Number)
  const then = new Date(y, m - 1, d)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((then.getTime() - today.getTime()) / 86_400_000)
}

export function filterTasks(tasks: Task[], filter: TaskFilter, now: Date, query = ''): Task[] {
  const day = ymd(now)
  const tokens = queryTokens(query)
  return tasks.filter(t => {
    if (t.status === 'archived') return false
    if (tokens.length) {
      const hay = normalize(
        `${t.title} ${t.description} ${t.tags.join(' ')} ${t.subtasks.map(x => x.title).join(' ')}`
      )
      if (!tokens.every(token => hay.includes(token))) return false
    }
    switch (filter) {
      case 'today':
        return isOpen(t) && (dueDay(t) === day || startDay(t) === day)
      case 'overdue':
        return isOpen(t) && !!dueDay(t) && dueDay(t)! < day
      case 'high':
        return isOpen(t) && (t.priority === 'high' || t.priority === 'critical')
      case 'done':
        return t.status === 'done'
      default:
        return t.status !== 'done'
    }
  })
}

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1
    const byPriority = RANK[a.priority] - RANK[b.priority]
    if (byPriority !== 0) return byPriority
    const ad = a.dueAt ?? a.startAt ?? '9999'
    const bd = b.dueAt ?? b.startAt ?? '9999'
    if (ad !== bd) return ad.localeCompare(bd)
    if (a.order !== b.order) return a.order - b.order
    return a.createdAt.localeCompare(b.createdAt) || a.title.localeCompare(b.title, 'ar')
  })
}

export interface TaskGroup {
  key: string
  label: string
  tasks: Task[]
}

const BUCKETS: { key: string; label: string }[] = [
  { key: 'overdue', label: 'متأخر' },
  { key: 'today', label: 'النهاردة' },
  { key: 'tomorrow', label: 'بكرة' },
  { key: 'week', label: 'الأسبوع الجاي' },
  { key: 'later', label: 'بعد كده' },
  { key: 'none', label: 'من غير موعد' }
]

export function groupTasks(tasks: Task[], now: Date): TaskGroup[] {
  const buckets = new Map<string, Task[]>(BUCKETS.map(b => [b.key, []]))

  for (const t of tasks) {
    const day = dueDay(t) ?? startDay(t)
    if (!day) {
      buckets.get('none')!.push(t)
      continue
    }
    const diff = dayDiff(day, now)
    if (diff < 0) buckets.get('overdue')!.push(t)
    else if (diff === 0) buckets.get('today')!.push(t)
    else if (diff === 1) buckets.get('tomorrow')!.push(t)
    else if (diff <= 7) buckets.get('week')!.push(t)
    else buckets.get('later')!.push(t)
  }

  return BUCKETS.map(b => ({ ...b, tasks: sortTasks(buckets.get(b.key)!) })).filter(g => g.tasks.length > 0)
}

export function taskCounts(tasks: Task[], now: Date): { total: number; open: number } {
  const live = tasks.filter(t => t.status !== 'archived')
  const day = ymd(now)
  return {
    total: live.length,
    open: live.filter(t => isOpen(t) && (!dueDay(t) || dueDay(t)! <= day)).length
  }
}

/** "النهاردة 4:30 م", "بكرة", "18 ديسمبر", or '' when a task has no date. */
export function dueLabel(t: Task, now: Date): string {
  const day = dueDay(t) ?? startDay(t)
  if (!day) return ''
  const diff = dayDiff(day, now)
  if (diff === 0) return 'النهاردة'
  if (diff === 1) return 'بكرة'
  if (diff === -1) return 'امبارح'
  if (diff < 0) return `متأخر ${Math.abs(diff)} يوم`
  const months = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ]
  const [y, m, d] = day.split('-').map(Number)
  return y === now.getFullYear() ? `${d} ${months[m - 1]}` : `${d} ${months[m - 1]} ${y}`
}

export function subtaskProgress(t: Task): string {
  if (t.subtasks.length === 0) return ''
  return `${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}`
}

export const RECURRENCE_LABEL: Record<'daily' | 'weekly' | 'monthly', string> = {
  daily: 'كل يوم',
  weekly: 'كل أسبوع',
  monthly: 'كل شهر'
}

const addDays = (d: Date, n: number) => {
  const c = new Date(d)
  c.setDate(c.getDate() + n)
  return c
}

/** The same day-of-month `months` later, clamped, always anchored on `base`:
    31 January plus one month is 28 February, plus two is 31 March again. */
const addMonthsAnchored = (base: Date, months: number) => {
  const first = new Date(base.getFullYear(), base.getMonth() + months, 1, base.getHours(), base.getMinutes(), base.getSeconds(), base.getMilliseconds())
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  first.setDate(Math.min(base.getDate(), last))
  return first
}

/**
 * The next due date after finishing a recurring task, or null when the series
 * is over. It always lands today or later, so finishing a week-old daily task
 * does not hand back a week of overdue copies — however old the task is, the
 * jump is computed, not walked day by day.
 */
export function nextDue(dueAt: string, rec: Recurrence, now: Date): string | null {
  if (rec.freq !== 'daily' && rec.freq !== 'weekly' && rec.freq !== 'monthly') return null
  const base = new Date(dueAt)
  if (Number.isNaN(base.getTime())) return null
  const step = Math.max(1, Math.floor(rec.interval) || 1)
  const today = ymd(now)

  let next: Date
  if (rec.freq === 'monthly') {
    // whole months between the due month and this one, then settle by day
    let k = Math.max(
      1,
      Math.ceil(((now.getFullYear() - base.getFullYear()) * 12 + (now.getMonth() - base.getMonth())) / step)
    )
    next = addMonthsAnchored(base, k * step)
    while (ymd(next) < today) next = addMonthsAnchored(base, ++k * step)
    while (k > 1 && ymd(addMonthsAnchored(base, (k - 1) * step)) >= today) next = addMonthsAnchored(base, --k * step)
  } else {
    const stepDays = rec.freq === 'daily' ? step : 7 * step
    const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    const gapDays = Math.round((startOf(now) - startOf(base)) / 86_400_000)
    const k = Math.max(1, Math.ceil(gapDays / stepDays))
    next = addDays(base, k * stepDays)
    // a daylight-saving shift can move the local day by one; settle exactly
    while (ymd(next) < today) next = addDays(next, stepDays)
  }
  if (rec.until && ymd(next) > rec.until.slice(0, 10)) return null
  return next.toISOString()
}

/* ---------- dependencies ---------- */
/** The tasks this one waits on, in the order they were picked. */
export function blockersOf(task: Task, tasks: Task[]): Task[] {
  const seen = new Set<string>()
  return (task.blockedBy ?? [])
    .filter(id => id !== task.id && !seen.has(id) && (seen.add(id), true))
    .map(id => tasks.find(t => t.id === id))
    .filter((t): t is Task => Boolean(t))
}

/** Still waiting while any task it depends on is not finished. */
export function isBlocked(task: Task, tasks: Task[]): boolean {
  return blockersOf(task, tasks).some(t => t.status !== 'done' && t.status !== 'archived')
}

/** Short line for the list: «متوقف على ٢». */
export function blockedLabel(task: Task, tasks: Task[]): string | undefined {
  const waiting = blockersOf(task, tasks).filter(t => t.status !== 'done' && t.status !== 'archived')
  if (waiting.length === 0) return undefined
  return `متوقف على ${waiting.length === 1 ? waiting[0].title : `${waiting.length} مهام`}`
}

/** Would making `blockerId` a dependency of `task` create a loop? */
export function makesLoop(task: Task, blockerId: string, tasks: Task[]): boolean {
  if (blockerId === task.id) return true
  const seen = new Set<string>()
  const walk = (id: string): boolean => {
    if (id === task.id) return true
    if (seen.has(id)) return false
    seen.add(id)
    const t = tasks.find(x => x.id === id)
    return (t?.blockedBy ?? []).some(walk)
  }
  return walk(blockerId)
}

/* ---------- reminders ---------- */
export type ReminderLead = 'none' | 'due' | 'm10' | 'h1' | 'custom'

export const REMINDER_LABEL: Record<Exclude<ReminderLead, 'custom'>, string> = {
  none: 'من غير تنبيه',
  due: 'في الميعاد',
  m10: 'قبل ١٠ دقايق',
  h1: 'قبل ساعة'
}

/** Where the reminder sits relative to the due date, for the editor's chips. */
export function reminderLead(task: Pick<Task, 'dueAt' | 'reminderAt'>, leadMinutes = 10): ReminderLead {
  if (!task.reminderAt) return 'none'
  if (!task.dueAt) return 'custom'
  const diff = Math.round((new Date(task.dueAt).getTime() - new Date(task.reminderAt).getTime()) / 60000)
  if (diff === 0) return 'due'
  if (diff === leadMinutes) return 'm10'
  if (diff === 60) return 'h1'
  return 'custom'
}

/** The reminder time a lead choice means, or undefined for «من غير تنبيه». */
export function reminderFor(dueAt: string | undefined, lead: ReminderLead): string | undefined {
  if (lead === 'none') return undefined
  if (!dueAt) return undefined
  const due = new Date(dueAt).getTime()
  const before = lead === 'due' ? 0 : lead === 'h1' ? 60 : lead === 'm10' ? 10 : 0
  return new Date(due - before * 60000).toISOString()
}

/**
 * The reminder after the due date moves: it keeps the same distance from the
 * due time, so pushing a task to tomorrow pushes its nudge with it instead of
 * leaving it ringing in the past.
 */
export function shiftReminder(
  oldDueAt: string | undefined,
  newDueAt: string | undefined,
  reminderAt: string | undefined
): string | undefined {
  if (!reminderAt || !newDueAt) return undefined
  if (!oldDueAt) return reminderAt
  const shift = new Date(newDueAt).getTime() - new Date(oldDueAt).getTime()
  if (!Number.isFinite(shift)) return reminderAt
  return new Date(new Date(reminderAt).getTime() + shift).toISOString()
}

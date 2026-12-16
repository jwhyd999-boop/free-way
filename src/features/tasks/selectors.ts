/* ============================================================
   FREE WAY — task list selectors
   Pure functions: filtering, grouping, sorting and the one-line
   meta a row shows. `now` is always passed in.
   ============================================================ */
import { ymd, type Recurrence, type Task } from '../../core'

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

const dueDay = (t: Task) => t.dueAt?.slice(0, 10)
const isOpen = (t: Task) => t.status !== 'done' && t.status !== 'archived'

const dayDiff = (day: string, now: Date): number => {
  const [y, m, d] = day.split('-').map(Number)
  const then = new Date(y, m - 1, d)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((then.getTime() - today.getTime()) / 86_400_000)
}

export function filterTasks(tasks: Task[], filter: TaskFilter, now: Date, query = ''): Task[] {
  const day = ymd(now)
  const q = query.trim()
  return tasks.filter(t => {
    if (t.status === 'archived') return false
    if (q && !`${t.title} ${t.description} ${t.tags.join(' ')}`.includes(q)) return false
    switch (filter) {
      case 'today':
        return isOpen(t) && (dueDay(t) === day || t.startAt?.slice(0, 10) === day)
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
    const byPriority = RANK[a.priority] - RANK[b.priority]
    if (byPriority !== 0) return byPriority
    const ad = a.dueAt ?? a.startAt ?? '9999'
    const bd = b.dueAt ?? b.startAt ?? '9999'
    if (ad !== bd) return ad.localeCompare(bd)
    return a.order - b.order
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
    const day = dueDay(t) ?? t.startAt?.slice(0, 10)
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
  const day = dueDay(t) ?? t.startAt?.slice(0, 10)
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
  const [, m, d] = day.split('-').map(Number)
  return `${d} ${months[m - 1]}`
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

/** Same day of the month, clamped: 31 January plus one month is 28 February. */
const addMonths = (d: Date, n: number) => {
  const c = new Date(d)
  const day = c.getDate()
  c.setDate(1)
  c.setMonth(c.getMonth() + n)
  const last = new Date(c.getFullYear(), c.getMonth() + 1, 0).getDate()
  c.setDate(Math.min(day, last))
  return c
}

/**
 * The next due date after finishing a recurring task, or null when the series
 * is over. It always lands today or later, so finishing a week-old daily task
 * does not hand back a week of overdue copies.
 */
export function nextDue(dueAt: string, rec: Recurrence, now: Date): string | null {
  if (rec.freq !== 'daily' && rec.freq !== 'weekly' && rec.freq !== 'monthly') return null
  const step = Math.max(1, rec.interval || 1)
  const advance = (d: Date) =>
    rec.freq === 'daily' ? addDays(d, step) : rec.freq === 'weekly' ? addDays(d, 7 * step) : addMonths(d, step)
  let next = advance(new Date(dueAt))
  const today = ymd(now)
  for (let i = 0; i < 400 && ymd(next) < today; i++) next = advance(next)
  if (rec.until && ymd(next) > rec.until.slice(0, 10)) return null
  return next.toISOString()
}

/* ---------- dependencies ---------- */
/** The tasks this one waits on, in the order they were picked. */
export function blockersOf(task: Task, tasks: Task[]): Task[] {
  return (task.blockedBy ?? []).map(id => tasks.find(t => t.id === id)).filter((t): t is Task => Boolean(t))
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

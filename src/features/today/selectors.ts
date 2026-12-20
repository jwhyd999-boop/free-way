/* ============================================================
   FREE WAY — Command Center selectors
   Pure functions over already-loaded data. No Dexie, no React,
   no Date.now() inside: the caller passes `now`, so every rule
   below is unit-testable and reproducible.
   ============================================================ */
import { ymd, type Task, type CalEvent, type Habit, type HabitLog } from '../../core'
import type { MoneyAccount, Txn } from '../../money'
import { totalBalance } from '../../money'
import { localDay, occurrencesIn } from '../calendar/selectors'
import { isBlocked } from '../tasks/selectors'

const isOpen = (t: Task) => t.status !== 'done' && t.status !== 'archived'

export const greeting = (now: Date): string => {
  const h = now.getHours()
  if (h < 5) return 'مساء الخير'
  if (h < 12) return 'صباح الخير'
  if (h < 17) return 'نهارك سعيد'
  return 'مساء الخير'
}

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩']

/** "16:30" on today's device clock reads as "4:30 م" in the UI. */
export function timeLabel(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const h24 = d.getHours()
  const h = h24 % 12 === 0 ? 12 : h24 % 12
  const m = String(d.getMinutes()).padStart(2, '0')
  return `${h}:${m} ${h24 < 12 ? 'ص' : 'م'}`
}

export const arabicDigits = (n: number | string): string =>
  String(n).replace(/[0-9]/g, d => AR_DIGITS[Number(d)])

export const dayLabel = (now: Date): string => {
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
  const months = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ]
  return `${days[now.getDay()]} ${now.getDate()} ${months[now.getMonth()]}`
}

export interface DayStats {
  done: number
  remaining: number
  overdue: number
  pct: number
}

/** What the four tiles read. `done` counts tasks finished today, not all done ever. */
export function dayStats(tasks: Task[], now: Date): DayStats {
  const day = ymd(now)
  let done = 0
  let remaining = 0
  let overdue = 0
  for (const t of tasks) {
    if (t.status === 'archived') continue
    const due = localDay(t.dueAt)
    const finishedToday = t.status === 'done' && localDay(t.completedAt) === day
    if (finishedToday) {
      done++
      continue
    }
    if (!isOpen(t)) continue
    if (due === day || localDay(t.startAt) === day) remaining++
    if (due && due < day) overdue++
  }
  const total = done + remaining
  return { done, remaining, overdue, pct: total === 0 ? 0 : Math.round((done / total) * 100) }
}

export interface TimelineItem {
  id: string
  kind: 'task' | 'event'
  at: string
  title: string
  meta: string
  tone: 'gold' | 'plain' | 'red'
}

/**
 * Today's plan: timed events plus tasks that carry a time today, in clock order.
 * Untimed tasks are not on the plan; they belong to the task list.
 */
export function timeline(tasks: Task[], events: CalEvent[], now: Date): TimelineItem[] {
  const day = ymd(now)
  const items: TimelineItem[] = []

  // a recurring event is on today's plan on every occurrence, not only the
  // day the series was created
  for (const o of occurrencesIn(events, day, day)) {
    items.push({
      id: o.event.id,
      kind: 'event',
      at: o.startAt,
      title: o.event.title,
      meta: o.event.locked ? 'موعد مثبّت' : `موعد · لحد ${timeLabel(o.endAt)}`,
      tone: 'plain'
    })
  }

  for (const t of tasks) {
    if (!isOpen(t) || !t.startAt || localDay(t.startAt) !== day) continue
    const mins = t.estimateMin ? `${t.estimateMin} دقيقة` : 'مهمة'
    items.push({
      id: t.id,
      kind: 'task',
      at: t.startAt,
      title: t.title,
      meta: mins,
      tone: t.priority === 'critical' || t.priority === 'high' ? 'gold' : 'plain'
    })
  }

  return items.sort((a, b) => a.at.localeCompare(b.at) || a.title.localeCompare(b.title, 'ar'))
}

const PRIORITY_RANK: Record<Task['priority'], number> = { critical: 0, high: 1, medium: 2, low: 3 }

/**
 * The one task the hero card shows. Overdue first, then due today, then
 * anything else open; inside a bucket the higher priority wins, then the
 * earlier due time. Deterministic, so the card does not flicker.
 */
export function nextTask(tasks: Task[], now: Date): Task | null {
  const day = ymd(now)
  const open = tasks.filter(isOpen)
  if (open.length === 0) return null

  const bucket = (t: Task): number => {
    const due = localDay(t.dueAt)
    if (due && due < day) return 0
    if (due === day || localDay(t.startAt) === day) return 1
    if (t.status === 'doing') return 2
    return 3
  }

  // a task waiting on another one cannot be started, so it never leads while
  // anything unblocked exists
  const ready = open.filter(t => !isBlocked(t, tasks))
  const pool = ready.length ? ready : open

  return [...pool].sort((a, b) => {
    const byBucket = bucket(a) - bucket(b)
    if (byBucket !== 0) return byBucket
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1
    const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
    if (byPriority !== 0) return byPriority
    const ad = a.dueAt ?? a.startAt ?? '9999'
    const bd = b.dueAt ?? b.startAt ?? '9999'
    return ad.localeCompare(bd) || a.order - b.order
  })[0]
}

export interface HabitToday {
  id: string
  name: string
  done: boolean
  pct: number
  /** scheduled for today (or already ticked): off-day habits stay off the card */
  dueToday: boolean
}

/** Today's habits with the ring value = completion over the days it was due. */
export function habitsToday(habits: Habit[], logs: HabitLog[], now: Date): HabitToday[] {
  const day = ymd(now)
  return habits
    .filter(h => !h.archived)
    .map(h => {
      const mine = new Set(logs.filter(l => l.habitId === h.id).map(l => l.date.slice(0, 10)))
      const doneToday = mine.has(day)
      const scheduled = [...new Set((h.days ?? []).filter(d => d >= 0 && d <= 6))]
      const isDueOn = (d: Date) => scheduled.length === 0 || scheduled.includes(d.getDay())
      let hits = 0
      let due = 0
      for (let i = 0; i < 7; i++) {
        const d = new Date(now)
        d.setDate(d.getDate() - i)
        if (isDueOn(d) || mine.has(ymd(d))) due++
        if (mine.has(ymd(d))) hits++
      }
      return {
        id: h.id,
        name: h.name,
        done: doneToday,
        pct: due === 0 ? 0 : Math.round((hits / due) * 100),
        dueToday: isDueOn(now) || doneToday
      }
    })
    .filter(h => h.dueToday)
}

export interface MoneyToday {
  spent: number
  earned: number
  balance: number
}

export function moneyToday(accounts: MoneyAccount[], txns: Txn[], now: Date): MoneyToday {
  const day = ymd(now)
  let spent = 0
  let earned = 0
  for (const t of txns) {
    if (t.at.slice(0, 10) !== day) continue
    if (t.kind === 'out') spent += t.amount
    if (t.kind === 'in') earned += t.amount
  }
  return { spent, earned, balance: totalBalance(accounts, txns) }
}

/* ---------- widgets ---------- */
export interface WidgetInfo {
  id: string
  label: string
  hint: string
}

/** Every block the Today screen can show, in the order a fresh install uses. */
export const WIDGETS: WidgetInfo[] = [
  { id: 'hero', label: 'المهمة الجاية', hint: 'أهم مهمة مستنية، بزرار ابدأ وخلّصتها' },
  { id: 'progress', label: 'إنجاز اليوم', hint: 'خلصوا وفاضلين ومتأخر ونسبة اليوم' },
  { id: 'plan', label: 'خطة النهاردة', hint: 'المهام والمواعيد اللي ليها وقت، بالترتيب' },
  { id: 'habits', label: 'العادات', hint: 'حلقات الالتزام وآخر ٧ أيام' },
  { id: 'money', label: 'الفلوس', hint: 'الرصيد ومصروف النهاردة' }
]

export interface WidgetRow extends WidgetInfo {
  hidden: boolean
}

/**
 * The widgets to draw, in the user's order. An id this build does not know is
 * dropped, and a widget added since the settings were saved is appended, so an
 * old settings row never hides a new block for good.
 */
export function orderWidgets(stored?: { id: string; hidden: boolean }[]): WidgetRow[] {
  const known = new Map(WIDGETS.map(w => [w.id, w]))
  const seen = new Set<string>()
  const out: WidgetRow[] = []
  for (const row of stored ?? []) {
    const info = known.get(row.id)
    if (!info || seen.has(row.id)) continue
    seen.add(row.id)
    out.push({ ...info, hidden: row.hidden === true })
  }
  for (const info of WIDGETS) {
    if (!seen.has(info.id)) out.push({ ...info, hidden: false })
  }
  return out
}

/** Moves one widget one place up (-1) or down (1). */
export function moveWidget<T extends { id: string }>(rows: T[], id: string, dir: -1 | 1): T[] {
  const at = rows.findIndex(r => r.id === id)
  const to = at + dir
  if (at < 0 || to < 0 || to >= rows.length) return rows
  const next = [...rows]
  const [row] = next.splice(at, 1)
  next.splice(to, 0, row)
  return next
}

/** The same rows as settings stores them. */
export const widgetsPatch = (rows: WidgetRow[]): { id: string; hidden: boolean }[] =>
  rows.map(r => ({ id: r.id, hidden: r.hidden }))

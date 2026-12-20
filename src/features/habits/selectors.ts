/* ============================================================
   FREE WAY — habit maths
   Everything the habits screen shows is derived here from the
   habit rows and their logs: the streak, the week, the dots and
   the four-week bars. No counters are stored, so nothing can
   drift out of step with the logs.
   ============================================================ */
import { weekDays, weekdayLetter, ymd, type Habit, type HabitLog } from '../../core'

export { weekDays, weekdayLetter }

export function lastDays(n: number, now: Date): string[] {
  const out: string[] = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    out.push(ymd(d))
  }
  return out
}

export interface HabitDot {
  date: string
  letter: string
  done: boolean
  today: boolean
  /** a day that has not happened yet: shown, not tappable */
  future: boolean
}

/** The weekdays a habit is actually scheduled on; junk values do not count. */
export const scheduledDays = (h: Habit): number[] =>
  [...new Set((h.days ?? []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))]

/** A habit with no schedule is due every day. */
export const isDue = (h: Habit, date: string): boolean => {
  const days = scheduledDays(h)
  return days.length === 0 || days.includes(new Date(`${date}T00:00:00`).getDay())
}

/** The day the habit started counting from, or '' when it is unknown. */
const createdDay = (h: Habit): string => (h.createdAt ?? '').slice(0, 10)

export interface HabitStat {
  id: string
  name: string
  icon: string
  doneToday: boolean
  /** scheduled for today, or ticked anyway */
  dueToday: boolean
  weekCount: number
  target: number
  /** consecutive days up to today; a day not ticked yet does not break it */
  streak: number
  /** share of the last 30 days it was ticked */
  rate: number
  dots: HabitDot[]
}

export function habitStat(habit: Habit, logs: HabitLog[], now: Date): HabitStat {
  const mine = new Set(logs.filter(l => l.habitId === habit.id).map(l => l.date.slice(0, 10)))
  const today = ymd(now)

  // days the habit is not scheduled for neither count nor break the run
  let streak = 0
  const cursor = new Date(now)
  for (let i = 0; i < 800; i++) {
    const key = ymd(cursor)
    if (mine.has(key)) streak++
    else if (isDue(habit, key) && key !== today) break
    cursor.setDate(cursor.getDate() - 1)
  }

  const week = weekDays(now)
  // the rate only judges days the habit existed for: a habit created
  // yesterday is not 3% committed because of the 29 days before it
  const born = createdDay(habit)
  const month = lastDays(30, now).filter(d => !born || d >= born)
  const dueDays = month.filter(d => isDue(habit, d) || mine.has(d)).length || 1
  const rate = Math.min(100, Math.round((month.filter(d => mine.has(d)).length / dueDays) * 100))

  return {
    id: habit.id,
    name: habit.name,
    icon: habit.icon,
    doneToday: mine.has(today),
    dueToday: isDue(habit, today) || mine.has(today),
    weekCount: week.filter(d => mine.has(d)).length,
    target:
      habit.targetPerWeek > 0
        ? Math.min(7, Math.round(habit.targetPerWeek))
        : scheduledDays(habit).length || 7,
    streak,
    rate,
    dots: week.map(d => ({
      date: d,
      letter: weekdayLetter(d),
      done: mine.has(d),
      today: d === today,
      future: d > today
    }))
  }
}

/** Due and not done yet comes first, then not-due, then done; inside a group
    whatever is furthest from its target leads. */
export function sortHabits(habits: Habit[], logs: HabitLog[], now: Date): HabitStat[] {
  const rank = (h: HabitStat) => (h.doneToday ? 2 : h.dueToday ? 0 : 1)
  return habits
    .filter(h => !h.archived)
    .map(h => habitStat(h, logs, now))
    .sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b)
      const aLeft = a.target - a.weekCount
      const bLeft = b.target - b.weekCount
      if (aLeft !== bLeft) return bLeft - aLeft
      return a.name.localeCompare(b.name, 'ar')
    })
}

/** How many of the active habits are ticked today. */
export function todayTally(habits: Habit[], logs: HabitLog[], now: Date): { done: number; total: number } {
  const active = habits.filter(h => !h.archived)
  const stats = active.map(h => habitStat(h, logs, now)).filter(s => s.dueToday)
  return { done: stats.filter(s => s.doneToday).length, total: stats.length }
}

export interface WeekBar {
  label: string
  /** 0..100, the share of that week's targets that were met */
  pct: number
  done: number
  possible: number
}

/** Four weeks of history, oldest first, measured against each habit's target. */
export function weeklyBars(habits: Habit[], logs: HabitLog[], now: Date, weeks = 4): WeekBar[] {
  const active = habits.filter(h => !h.archived)
  const out: WeekBar[] = []
  for (let w = weeks - 1; w >= 0; w--) {
    const end = new Date(now)
    end.setDate(end.getDate() - w * 7)
    const days = lastDays(7, end)
    let done = 0
    let possible = 0
    for (const h of active) {
      const mine = new Set(logs.filter(l => l.habitId === h.id).map(l => l.date.slice(0, 10)))
      const born = createdDay(h)
      const lived = days.filter(d => !born || d >= born)
      done += lived.filter(d => mine.has(d)).length
      // weeks before the habit existed ask nothing of it
      const scheduled = scheduledDays(h)
      possible += scheduled.length
        ? lived.filter(d => isDue(h, d)).length
        : Math.min(h.targetPerWeek > 0 ? h.targetPerWeek : 7, lived.length)
    }
    out.push({
      label: w === 0 ? 'الأسبوع ده' : `قبل ${w} أسبوع`,
      pct: possible === 0 ? 0 : Math.min(100, Math.round((done / possible) * 100)),
      done,
      possible
    })
  }
  return out
}

/** The longest run the user has going right now, across every habit. */
export function bestStreak(habits: Habit[], logs: HabitLog[], now: Date): number {
  return habits.filter(h => !h.archived).reduce((best, h) => Math.max(best, habitStat(h, logs, now).streak), 0)
}

/**
 * The longest run this habit has ever had, not just the current one: days it
 * is not scheduled for neither count nor break the run, the same rule the
 * current streak uses.
 */
export function longestStreak(habit: Habit, logs: HabitLog[], now: Date): number {
  const mine = new Set(logs.filter(l => l.habitId === habit.id).map(l => l.date.slice(0, 10)))
  if (mine.size === 0) return 0
  const first = [...mine].sort()[0]
  const cursor = new Date(`${first}T12:00:00`)
  const today = ymd(now)
  let best = 0
  let run = 0
  for (let guard = 0; guard < 366 * 30; guard++) {
    const key = ymd(cursor)
    if (key > today) break
    if (mine.has(key)) {
      run++
      if (run > best) best = run
    } else if (isDue(habit, key) && key !== today) {
      run = 0
    }
    cursor.setDate(cursor.getDate() + 1)
  }
  return best
}

/** The longest run any active habit has ever had. */
export function bestLongestStreak(habits: Habit[], logs: HabitLog[], now: Date): number {
  return habits
    .filter(h => !h.archived)
    .reduce((best, h) => Math.max(best, longestStreak(h, logs, now)), 0)
}

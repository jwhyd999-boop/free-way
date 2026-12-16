/* ============================================================
   FREE WAY — calendar selectors
   The month grid is built as data, so the screen only paints it.
   The week starts on Saturday (the app's setting), which is also
   the order the approved design uses: س ح ن ث ر خ ج.
   ============================================================ */
import { ymd, type CalEvent, type Task } from '../../core'

export const WEEK_LETTERS = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'] // Saturday first
export const WEEK_FULL = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة']

const MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
]

export const monthLabel = (year: number, month: number): string => `${MONTHS[month]} ${year}`

export interface DayCell {
  date: string
  day: number
  inMonth: boolean
  isToday: boolean
}

/** Six rows of seven, starting on the Saturday on or before the first of the month. */
export function monthMatrix(year: number, month: number, today: Date): DayCell[][] {
  const first = new Date(year, month, 1)
  // getDay(): Sunday = 0 … Saturday = 6; we want Saturday = 0
  const offset = (first.getDay() + 1) % 7
  const start = new Date(year, month, 1 - offset)
  const todayKey = ymd(today)

  const weeks: DayCell[][] = []
  for (let w = 0; w < 6; w++) {
    const row: DayCell[] = []
    for (let d = 0; d < 7; d++) {
      const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d)
      const key = ymd(cur)
      row.push({ date: key, day: cur.getDate(), inMonth: cur.getMonth() === month, isToday: key === todayKey })
    }
    weeks.push(row)
  }
  // a trailing row that belongs entirely to the next month is noise
  const last = weeks[weeks.length - 1]
  if (last.every(c => !c.inMonth)) weeks.pop()
  return weeks
}

export interface DayItems {
  events: CalEvent[]
  tasks: Task[]
}

export function dayItems(events: CalEvent[], tasks: Task[], date: string): DayItems {
  return {
    events: events
      .filter(e => e.startAt.slice(0, 10) === date)
      .sort((a, b) => a.startAt.localeCompare(b.startAt)),
    tasks: tasks
      .filter(t => t.status !== 'archived' && (t.dueAt?.slice(0, 10) === date || t.startAt?.slice(0, 10) === date))
      .sort((a, b) => (a.startAt ?? a.dueAt ?? '').localeCompare(b.startAt ?? b.dueAt ?? ''))
  }
}

/** Which days carry something, so the grid can show a dot without loading anything. */
export function busyDays(events: CalEvent[], tasks: Task[]): Set<string> {
  const days = new Set<string>()
  for (const e of events) days.add(e.startAt.slice(0, 10))
  for (const t of tasks) {
    if (t.status === 'done' || t.status === 'archived') continue
    const d = t.dueAt?.slice(0, 10) ?? t.startAt?.slice(0, 10)
    if (d) days.add(d)
  }
  return days
}

export const clock = (iso: string): string => {
  const d = new Date(iso)
  const h = d.getHours()
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`
}

/** Builds the ISO pair for an event on `date` between two "HH:MM" strings. */
export function eventTimes(date: string, from: string, to: string): { startAt: string; endAt: string } {
  const [y, m, d] = date.split('-').map(Number)
  const [fh, fm] = from.split(':').map(Number)
  const [th, tm] = to.split(':').map(Number)
  return {
    startAt: new Date(y, m - 1, d, fh, fm, 0, 0).toISOString(),
    endAt: new Date(y, m - 1, d, th, tm, 0, 0).toISOString()
  }
}

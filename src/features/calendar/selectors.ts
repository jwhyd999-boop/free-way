/* ============================================================
   FREE WAY — calendar selectors
   The month grid is built as data, so the screen only paints it.
   The week starts on Saturday (the app's setting), which is also
   the order the approved design uses: س ح ن ث ر خ ج.
   ============================================================ */
import {
  defaultSettings,
  weekDays,
  ymd,
  type CalColor,
  type CalEvent,
  type Settings,
  type Task
} from '../../core'

export const WEEK_LETTERS = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'] // Saturday first
export const WEEK_FULL = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة']

const MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
]

/** The local calendar day an instant falls on; a bare date stays itself. */
export const localDay = (iso?: string): string | undefined => {
  if (!iso) return undefined
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? undefined : ymd(d)
}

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
  year = first.getFullYear()
  month = first.getMonth()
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
  events: Occurrence[]
  tasks: Task[]
}

/** One day's occurrences and due tasks, in clock order. */
export function dayItems(events: CalEvent[], tasks: Task[], date: string): DayItems {
  return {
    events: occurrencesIn(events, date, date).sort((a, b) => a.startAt.localeCompare(b.startAt)),
    tasks: tasks
      .filter(t => t.status !== 'archived' && (localDay(t.dueAt) === date || localDay(t.startAt) === date))
      .sort((a, b) => (a.startAt ?? a.dueAt ?? '').localeCompare(b.startAt ?? b.dueAt ?? ''))
  }
}

/** Which days carry something between two day keys, so the grid can show a dot. */
export function busyDays(events: CalEvent[], tasks: Task[], from: string, to: string): Set<string> {
  const days = new Set<string>()
  for (const o of occurrencesIn(events, from, to)) {
    const d = localDay(o.startAt)
    if (d) days.add(d)
  }
  for (const t of tasks) {
    if (t.status === 'done' || t.status === 'archived') continue
    // a task is on the day it starts and the day it is due; the dot matches the list
    for (const d of [localDay(t.startAt), localDay(t.dueAt)]) {
      if (d && d >= from && d <= to) days.add(d)
    }
  }
  return days
}

export const clock = (iso: string): string => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const h = d.getHours()
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`
}

/** Builds the ISO pair for an event on `date` between two "HH:MM" strings. */
export function eventTimes(date: string, from: string, to: string): { startAt: string; endAt: string } {
  const [y, m, d] = date.split('-').map(Number)
  const [fh, fm] = from.split(':').map(Number)
  const [th, tm] = to.split(':').map(Number)
  const startAt = new Date(y, m - 1, d, fh, fm, 0, 0)
  const endAt = new Date(y, m - 1, d, th, tm, 0, 0)
  // an end at or before the start is the small hours of the next day, not a
  // negative-length event
  if (endAt.getTime() <= startAt.getTime()) endAt.setDate(endAt.getDate() + 1)
  return { startAt: startAt.toISOString(), endAt: endAt.toISOString() }
}

/** Saturday → Friday of the week that holds `date`. */
export function weekOf(date: string): string[] {
  return weekDays(new Date(`${date}T12:00:00`))
}

export const shiftDate = (date: string, days: number): string => {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + days)
  return ymd(d)
}

export const weekLabel = (date: string): string => {
  const days = weekOf(date)
  const a = new Date(`${days[0]}T12:00:00`)
  const b = new Date(`${days[6]}T12:00:00`)
  const m = (d: Date) => MONTHS[d.getMonth()]
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${m(b)}`
    : `${a.getDate()} ${m(a)} – ${b.getDate()} ${m(b)}`
}

export interface AgendaDay {
  date: string
  events: Occurrence[]
  tasks: Task[]
}

/** Days from `from` on that hold something, in order. Empty days are left out. */
export function agenda(events: CalEvent[], tasks: Task[], from: string, span = 30): AgendaDay[] {
  const days = Math.max(0, Math.floor(span) || 0)
  if (days === 0) return []
  const to = shiftDate(from, days - 1)
  const eventsByDay = new Map<string, Occurrence[]>()
  for (const o of occurrencesIn(events, from, to)) {
    const key = localDay(o.startAt)
    if (key) eventsByDay.set(key, [...(eventsByDay.get(key) ?? []), o])
  }
  const tasksByDay = new Map<string, Task[]>()
  for (const t of tasks) {
    if (t.status === 'done' || t.status === 'archived') continue
    for (const key of new Set([localDay(t.startAt), localDay(t.dueAt)])) {
      if (key && key >= from && key <= to) tasksByDay.set(key, [...(tasksByDay.get(key) ?? []), t])
    }
  }
  const out: AgendaDay[] = []
  for (let i = 0; i < days; i++) {
    const date = shiftDate(from, i)
    const dayEvents = (eventsByDay.get(date) ?? []).sort((a, b) => a.startAt.localeCompare(b.startAt))
    const dayTasks = (tasksByDay.get(date) ?? []).sort((a, b) =>
      (a.startAt ?? a.dueAt ?? '').localeCompare(b.startAt ?? b.dueAt ?? '')
    )
    if (dayEvents.length || dayTasks.length) out.push({ date, events: dayEvents, tasks: dayTasks })
  }
  return out
}

/** Two events clash when one starts before the other ends. Touching is fine. */
export const overlaps = (a: { startAt: string; endAt: string }, b: { startAt: string; endAt: string }): boolean =>
  new Date(a.startAt).getTime() < new Date(b.endAt).getTime() &&
  new Date(b.startAt).getTime() < new Date(a.endAt).getTime()

/**
 * The events a new or moved one would clash with. A recurring event clashes
 * on every occurrence, not only on the day the series started, so the
 * occurrences around the slot are what get compared.
 */
export function findConflicts(
  events: CalEvent[],
  slot: { startAt: string; endAt: string },
  ignoreId?: string
): CalEvent[] {
  const from = shiftDate(localDay(slot.startAt) ?? '', -2)
  const to = localDay(slot.endAt) ?? from
  const hit = new Set<string>()
  for (const o of occurrencesIn(events, from, to)) {
    if (o.event.id !== ignoreId && overlaps(o, slot)) hit.add(o.event.id)
  }
  // a long one-off that started before the window still overlaps the slot
  for (const e of events) {
    if (e.id !== ignoreId && !e.recurrence && overlaps(e, slot)) hit.add(e.id)
  }
  return events.filter(e => hit.has(e.id))
}

/**
 * Ids of every event that clashes with another one. With a range, recurring
 * series are expanded inside it, so a weekly clash next week is marked even
 * though the two series started months apart.
 */
export function conflictIds(events: CalEvent[], from?: string, to?: string): Set<string> {
  const ids = new Set<string>()
  const spans: { id: string; startAt: string; endAt: string }[] =
    from && to
      ? occurrencesIn(events, from, to).map(o => ({ id: o.event.id, startAt: o.startAt, endAt: o.endAt }))
      : events.map(e => ({ id: e.id, startAt: e.startAt, endAt: e.endAt }))
  const sorted = spans
    .filter(x => new Date(x.endAt).getTime() > new Date(x.startAt).getTime())
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length && sorted[j].startAt < sorted[i].endAt; j++) {
      if (sorted[i].id !== sorted[j].id && overlaps(sorted[i], sorted[j])) {
        ids.add(sorted[i].id)
        ids.add(sorted[j].id)
      }
    }
  }
  return ids
}

export const RECURRENCE_LABEL: Record<string, string> = {
  daily: 'كل يوم',
  weekly: 'كل أسبوع',
  monthly: 'كل شهر'
}

/* ---------- calendars ---------- */
export const CAL_COLORS = ['gold', 'green', 'blue', 'rose'] as const

export const CAL_COLOR_LABEL: Record<string, string> = {
  gold: 'دهبي',
  green: 'أخضر',
  blue: 'أزرق',
  rose: 'وردي'
}

/** The calendars the user keeps; the defaults stand in until settings arrive. */
export const calendarsOf = (settings?: Settings): CalColor[] => {
  const seen = new Set<string>()
  return (settings?.calendars ?? defaultSettings.calendars ?? []).filter(c => {
    if (!c?.id || seen.has(c.id)) return false
    seen.add(c.id)
    return true
  })
}

/** Which calendar an event belongs to; an event with no id belongs to the first one. */
export function calendarOf(event: CalEvent, calendars: CalColor[]): CalColor | undefined {
  if (!calendars.length) return undefined
  return calendars.find(c => c.id === event.calendarId) ?? calendars[0]
}

/** Events on calendars the user switched off are left out of every view. */
export function visibleEvents(events: CalEvent[], settings?: Settings): CalEvent[] {
  const hidden = new Set(settings?.hiddenCalendars ?? [])
  return events.filter(e => !hidden.has(calendarOf(e, calendarsOf(settings))?.id ?? ''))
}

/* ---------- recurrence ---------- */
const dayKey = (d: Date): string => ymd(d)

/** One dated instance of an event, with its own key so two occurrences never collide in a list. */
export interface Occurrence {
  event: CalEvent
  startAt: string
  endAt: string
  key: string
}

const addMonthsClamped = (base: Date, months: number): Date => {
  const y = base.getFullYear()
  const m = base.getMonth() + months
  const last = new Date(y, m + 1, 0).getDate()
  return new Date(y, m, Math.min(base.getDate(), last), base.getHours(), base.getMinutes(), base.getSeconds(), 0)
}

/**
 * The dates of one event between two day keys, inclusive. A one-off event is just
 * one occurrence, so every view reads the same way. The cap stops a series that
 * started years ago from filling the screen.
 */
export function occurrencesOf(event: CalEvent, from: string, to: string, cap = 180): Occurrence[] {
  const start = new Date(event.startAt)
  const end = new Date(event.endAt)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || from > to) return []
  const span = Math.max(0, end.getTime() - start.getTime())
  const rec = event.recurrence
  if (!rec || rec.freq === 'custom') {
    const key = dayKey(start)
    return key >= from && key <= to ? [{ event, startAt: event.startAt, endAt: event.endAt, key }] : []
  }
  const step = Math.max(1, Math.floor(rec.interval) || 1)
  const until = rec.until?.slice(0, 10)
  const at = (k: number): Date =>
    rec.freq === 'monthly'
      ? addMonthsClamped(start, k * step)
      : new Date(
          start.getFullYear(),
          start.getMonth(),
          start.getDate() + k * step * (rec.freq === 'weekly' ? 7 : 1),
          start.getHours(),
          start.getMinutes(),
          start.getSeconds(),
          0
        )

  // Jump straight to the first occurrence that can fall in the range instead
  // of walking from the series start: a daily event created years ago must
  // still show up this week.
  const [fy, fm, fd] = from.split('-').map(Number)
  const gapDays = Math.round(
    (new Date(fy, fm - 1, fd).getTime() -
      new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()) /
      86_400_000
  )
  let k =
    rec.freq === 'monthly'
      ? Math.max(0, Math.floor(((fy - start.getFullYear()) * 12 + (fm - 1 - start.getMonth())) / step) - 1)
      : Math.max(0, Math.floor(gapDays / (step * (rec.freq === 'weekly' ? 7 : 1))) - 1)

  const out: Occurrence[] = []
  for (; out.length < cap; k++) {
    const when = at(k)
    const key = dayKey(when)
    if (until && key > until) break
    if (key > to) break
    if (key < from) continue
    out.push({
      event,
      startAt: when.toISOString(),
      endAt: new Date(when.getTime() + span).toISOString(),
      key: `${event.id}#${key}`
    })
  }
  return out
}

/** Every occurrence of every event between two day keys, oldest first. */
export function occurrencesIn(events: CalEvent[], from: string, to: string): Occurrence[] {
  return events.flatMap(e => occurrencesOf(e, from, to)).sort((a, b) => a.startAt.localeCompare(b.startAt))
}

/* ---------- time zones ---------- */
/** Minutes the zone is ahead of UTC at that instant. */
function zoneOffsetMinutes(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).formatToParts(at)
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0)
  const asUTC = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'))
  return Math.round((asUTC - at.getTime()) / 60000)
}

/** The wall clock of an instant in a zone, as "9:30 ص". No zone means the device's. */
export function wallClock(iso: string, tz?: string): string {
  if (!tz) return clock(iso)
  try {
    return wallClockIn(iso, tz)
  } catch {
    return clock(iso)
  }
}

function wallClockIn(iso: string, tz: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit'
  }).formatToParts(new Date(iso))
  const h = Number(parts.find(p => p.type === 'hour')?.value ?? 0) % 24
  const m = String(parts.find(p => p.type === 'minute')?.value ?? '00').padStart(2, '0')
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'ص' : 'م'}`
}

/** The instant a wall clock in a zone means, as ISO. No zone means the device's. */
export function zonedToInstant(date: string, hhmm: string, tz?: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = hhmm.split(':').map(Number)
  if (!tz) return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString()
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz })
  } catch {
    return new Date(y, m - 1, d, hh, mm, 0, 0).toISOString()
  }
  const guess = Date.UTC(y, m - 1, d, hh, mm)
  // two passes settle the offset across a daylight-saving change
  let offset = zoneOffsetMinutes(tz, new Date(guess))
  offset = zoneOffsetMinutes(tz, new Date(guess - offset * 60000))
  return new Date(guess - offset * 60000).toISOString()
}

/** A short list of zones to offer; the device's own is always first. */
export const ZONE_CHOICES: { tz: string; label: string }[] = [
  { tz: '', label: 'توقيت الجهاز' },
  { tz: 'Africa/Cairo', label: 'القاهرة' },
  { tz: 'Asia/Dubai', label: 'دبي' },
  { tz: 'Europe/London', label: 'لندن' },
  { tz: 'Europe/Berlin', label: 'برلين' },
  { tz: 'America/New_York', label: 'نيويورك' }
]

/* ---------- the week grid geometry ---------- */
export const GRID_START_HOUR = 7
export const GRID_END_HOUR = 22
export const HOUR_PX = 56
export const SNAP_MIN = 30

const pad2 = (n: number) => String(n).padStart(2, '0')

/** "09:30" → 570 minutes after midnight. */
export function minutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  const total = (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0)
  return Math.min(24 * 60, Math.max(0, total))
}

/** 570 → "09:30". */
export const hhmmOf = (minutes: number): string => {
  const clamped = Math.min(24 * 60 - 1, Math.max(0, Math.round(minutes) || 0))
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`
}

/** Any minute count snapped to the grid, kept inside the visible hours. */
export function snapMinutes(minutes: number): number {
  const snapped = Math.round(minutes / SNAP_MIN) * SNAP_MIN
  const low = GRID_START_HOUR * 60
  const high = GRID_END_HOUR * 60
  return Math.min(high, Math.max(low, snapped))
}

/** Where a pointer at `y` inside the grid lands, in minutes after midnight. */
export const minutesFromY = (y: number): number => snapMinutes(GRID_START_HOUR * 60 + (y / HOUR_PX) * 60)

/** Which of the seven columns a pointer at `x` is over. */
export function columnFromX(x: number, width: number, columns = 7): number {
  if (width <= 0) return 0
  return Math.min(columns - 1, Math.max(0, Math.floor((x / width) * columns)))
}

/** The top and height of an occurrence inside the grid, in pixels. */
export function slotBox(startAt: string, endAt: string): { top: number; height: number } {
  const start = new Date(startAt)
  const end = new Date(endAt)
  const gridFrom = GRID_START_HOUR * 60
  const gridTo = GRID_END_HOUR * 60
  const rawFrom = start.getHours() * 60 + start.getMinutes()
  // an event that runs past midnight fills the grid to its bottom edge
  const rawTo =
    localDay(endAt) !== localDay(startAt) && end.getTime() > start.getTime()
      ? gridTo
      : Math.max(rawFrom + SNAP_MIN, end.getHours() * 60 + end.getMinutes())
  const from = Math.min(gridTo - SNAP_MIN, Math.max(gridFrom, rawFrom))
  const to = Math.min(gridTo, Math.max(from + SNAP_MIN, rawTo))
  return {
    top: ((from - gridFrom) / 60) * HOUR_PX,
    height: Math.max(18, ((to - from) / 60) * HOUR_PX)
  }
}

export interface LaidOut {
  occ: Occurrence
  /** which side-by-side lane this occurrence sits in, 0-based */
  lane: number
  /** how many lanes its overlap cluster needs */
  lanes: number
}

/**
 * Side-by-side lanes for one day, so two events at the same hour sit next to
 * each other instead of one hiding the other.
 */
export function layoutDay(occurrences: Occurrence[]): LaidOut[] {
  const sorted = [...occurrences].sort(
    (a, b) => a.startAt.localeCompare(b.startAt) || b.endAt.localeCompare(a.endAt)
  )
  const out: LaidOut[] = []
  let cluster: LaidOut[] = []
  let laneEnds: string[] = []
  let clusterEnd = ''
  const flush = () => {
    for (const item of cluster) item.lanes = Math.max(1, laneEnds.length)
    out.push(...cluster)
    cluster = []
    laneEnds = []
    clusterEnd = ''
  }
  for (const occ of sorted) {
    if (cluster.length && occ.startAt >= clusterEnd) flush()
    let lane = laneEnds.findIndex(end => end <= occ.startAt)
    if (lane < 0) {
      lane = laneEnds.length
      laneEnds.push(occ.endAt)
    } else {
      laneEnds[lane] = occ.endAt
    }
    cluster.push({ occ, lane, lanes: 1 })
    if (occ.endAt > clusterEnd) clusterEnd = occ.endAt
  }
  flush()
  return out
}

/* ============================================================
   FREE WAY — focus maths
   A session is a finished span of work. The running timer is a
   plain object kept in localStorage so a reload, a phone call or
   a closed tab does not lose the countdown.
   ============================================================ */
import { weekDays, weekdayLetter, ymd, type FocusSession } from '../../core'

export interface FocusRun {
  startedAt: number
  endsAt: number
  mode: 'focus' | 'break'
  taskId?: string
  paused: boolean
  /** what is left, only meaningful while paused */
  remaining: number
  total: number
  /** the break this focus preset promised, in minutes */
  breakMinutes?: number
}

export const RUN_KEY = 'freeway.focus.run'

export const mmss = (ms: number): string => {
  const left = Math.max(0, Math.ceil((Number.isFinite(ms) ? ms : 0) / 1000))
  const h = Math.floor(left / 3600)
  const m = Math.floor((left % 3600) / 60)
  const s = left % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export const remainingOf = (run: FocusRun, now = Date.now()): number =>
  run.paused
    ? Math.min(Math.max(0, run.remaining || 0), Math.max(0, run.total || 0))
    : Math.max(0, run.endsAt - now)

/** How far through the run we are, 0..100. */
export const runProgress = (run: FocusRun, now = Date.now()): number => {
  const left = remainingOf(run, now)
  return run.total <= 0 ? 0 : Math.max(0, Math.min(100, Math.round(((run.total - left) / run.total) * 100)))
}

export const focusSessions = (sessions: FocusSession[]): FocusSession[] =>
  sessions.filter(s => s.mode === 'focus')

/** The local day a session belongs to: one started at 00:30 counts for that day. */
const sessionDay = (s: FocusSession): string => {
  const d = new Date(s.startedAt)
  return Number.isNaN(d.getTime()) ? '' : ymd(d)
}

export function minutesOn(sessions: FocusSession[], day: string): number {
  return focusSessions(sessions)
    .filter(s => sessionDay(s) === day)
    .reduce((a, s) => a + (Number.isFinite(s.minutes) && s.minutes > 0 ? s.minutes : 0), 0)
}

export const minutesToday = (sessions: FocusSession[], now: Date): number => minutesOn(sessions, ymd(now))

export const sessionsToday = (sessions: FocusSession[], now: Date): FocusSession[] => {
  const day = ymd(now)
  return focusSessions(sessions)
    .filter(s => sessionDay(s) === day)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

/** Days in a row with at least one finished focus session. */
export function focusStreak(sessions: FocusSession[], now: Date): number {
  const days = new Set(focusSessions(sessions).map(sessionDay).filter(Boolean))
  let streak = 0
  const cursor = new Date(now)
  if (!days.has(ymd(cursor))) cursor.setDate(cursor.getDate() - 1)
  while (days.has(ymd(cursor))) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export interface FocusDay {
  date: string
  label: string
  minutes: number
  today: boolean
  future: boolean
}

/** This week, Saturday first, the same columns the calendar and the habits use. */
export function lastSeven(sessions: FocusSession[], now: Date): FocusDay[] {
  const today = ymd(now)
  return weekDays(now).map(key => ({
    date: key,
    label: weekdayLetter(key),
    minutes: minutesOn(sessions, key),
    today: key === today,
    future: key > today
  }))
}

export const pctOf = (value: number, target: number): number =>
  target <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((value / target) * 100)))

/** A finished run turns into a session; a run shorter than a minute is dropped. */
export function toSession(run: FocusRun, now = Date.now()): FocusSession | null {
  const minutes = Math.max(0, Math.round((run.total - remainingOf(run, now)) / 60000))
  if (minutes < 1) return null
  return {
    id: '',
    taskId: run.taskId,
    startedAt: new Date(run.startedAt).toISOString(),
    endedAt: new Date(now).toISOString(),
    minutes,
    mode: run.mode
  }
}

/** Reads a stored run and drops it if it already ran out while the tab was closed. */
export function loadRun(raw: string | null): FocusRun | null {
  if (!raw) return null
  try {
    const run = JSON.parse(raw) as FocusRun
    if (!run || typeof run !== 'object') return null
    if (!Number.isFinite(run.endsAt) || !Number.isFinite(run.startedAt)) return null
    if (!Number.isFinite(run.total) || run.total <= 0 || run.total > 12 * 3600_000) return null
    if (run.mode !== 'focus' && run.mode !== 'break') return null
    if (!run.paused && run.endsAt < Date.now() - 60_000) return null
    return {
      startedAt: run.startedAt,
      endsAt: run.endsAt,
      mode: run.mode,
      taskId: typeof run.taskId === 'string' ? run.taskId : undefined,
      paused: run.paused === true,
      remaining: Math.min(Math.max(0, Number(run.remaining) || 0), run.total),
      total: run.total,
      breakMinutes:
        Number.isFinite(run.breakMinutes) && run.breakMinutes! > 0 ? run.breakMinutes : undefined
    }
  } catch {
    return null
  }
}

/* ============================================================
   FREE WAY — focus maths
   A session is a finished span of work. The running timer is a
   plain object kept in localStorage so a reload, a phone call or
   a closed tab does not lose the countdown.
   ============================================================ */
import { ymd, type FocusSession } from '../../core'

export interface FocusRun {
  startedAt: number
  endsAt: number
  mode: 'focus' | 'break'
  taskId?: string
  paused: boolean
  /** what is left, only meaningful while paused */
  remaining: number
  total: number
}

export const RUN_KEY = 'freeway.focus.run'

export const mmss = (ms: number): string => {
  const left = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(left / 60)
  const s = left % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export const remainingOf = (run: FocusRun, now = Date.now()): number =>
  run.paused ? run.remaining : Math.max(0, run.endsAt - now)

/** How far through the run we are, 0..100. */
export const runProgress = (run: FocusRun, now = Date.now()): number => {
  const left = remainingOf(run, now)
  return run.total === 0 ? 0 : Math.round(((run.total - left) / run.total) * 100)
}

export const focusSessions = (sessions: FocusSession[]): FocusSession[] =>
  sessions.filter(s => s.mode === 'focus')

export function minutesOn(sessions: FocusSession[], day: string): number {
  return focusSessions(sessions)
    .filter(s => s.startedAt.slice(0, 10) === day)
    .reduce((a, s) => a + s.minutes, 0)
}

export const minutesToday = (sessions: FocusSession[], now: Date): number => minutesOn(sessions, ymd(now))

export const sessionsToday = (sessions: FocusSession[], now: Date): FocusSession[] => {
  const day = ymd(now)
  return focusSessions(sessions)
    .filter(s => s.startedAt.slice(0, 10) === day)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

/** Days in a row with at least one finished focus session. */
export function focusStreak(sessions: FocusSession[], now: Date): number {
  const days = new Set(focusSessions(sessions).map(s => s.startedAt.slice(0, 10)))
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
}

/** The last seven days, for the little bar chart under the timer. */
export function lastSeven(sessions: FocusSession[], now: Date): FocusDay[] {
  const WD = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س']
  const out: FocusDay[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const key = ymd(d)
    out.push({
      date: key,
      label: WD[d.getDay()],
      minutes: minutesOn(sessions, key),
      today: i === 0
    })
  }
  return out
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
    if (typeof run?.endsAt !== 'number' || typeof run?.total !== 'number') return null
    if (!run.paused && run.endsAt < Date.now() - 60_000) return null
    return run
  } catch {
    return null
  }
}

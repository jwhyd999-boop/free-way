import { describe, expect, it } from 'vitest'
import type { FocusSession } from '../../core'
import {
  RUN_KEY,
  focusStreak,
  lastSeven,
  loadRun,
  minutesToday,
  mmss,
  pctOf,
  remainingOf,
  runProgress,
  sessionsToday,
  toSession,
  type FocusRun
} from './selectors'

const NOW = new Date(2026, 11, 16, 12, 0, 0)

const session = (startedAt: string, minutes = 25, mode: 'focus' | 'break' = 'focus'): FocusSession => ({
  id: startedAt,
  startedAt,
  endedAt: startedAt,
  minutes,
  mode
})

const run = (patch: Partial<FocusRun> = {}): FocusRun => ({
  startedAt: Date.now() - 5 * 60000,
  endsAt: Date.now() + 20 * 60000,
  mode: 'focus',
  paused: false,
  remaining: 20 * 60000,
  total: 25 * 60000,
  ...patch
})

describe('mmss', () => {
  it('pads both halves and never goes negative', () => {
    expect(mmss(25 * 60000)).toBe('25:00')
    expect(mmss(61_000)).toBe('01:01')
    expect(mmss(-5000)).toBe('00:00')
  })
})

describe('remainingOf and runProgress', () => {
  it('counts down from the wall clock while running', () => {
    const now = 1_000_000
    const r = run({ startedAt: now - 60000, endsAt: now + 40000, total: 100000 })
    expect(remainingOf(r, now)).toBe(40000)
    expect(runProgress(r, now)).toBe(60)
  })

  it('freezes at the stored remainder while paused', () => {
    const r = run({ paused: true, remaining: 12000, total: 100000 })
    expect(remainingOf(r, Date.now() + 999999)).toBe(12000)
    expect(runProgress(r, 0)).toBe(88)
  })
})

describe('focus maths', () => {
  const at = (daysAgo: number, hour: number) => {
    const d = new Date(NOW)
    d.setDate(d.getDate() - daysAgo)
    d.setHours(hour, 0, 0, 0)
    return d.toISOString()
  }
  const sessions = [
    session(at(0, 8), 25),
    session(at(0, 9), 30),
    session(at(0, 10), 10, 'break'),
    session(at(1, 9), 50)
  ]

  it('adds up focus minutes only, ignoring breaks', () => {
    expect(minutesToday(sessions, NOW)).toBe(55)
  })

  it('lists today newest first', () => {
    const rows = sessionsToday(sessions, NOW)
    expect(rows).toHaveLength(2)
    expect(rows.every(s => s.mode === 'focus')).toBe(true)
    expect(rows[0].startedAt > rows[1].startedAt).toBe(true)
  })

  it('counts consecutive days with a session', () => {
    const day = (offset: number) => {
      const d = new Date(NOW)
      d.setDate(d.getDate() - offset)
      return d
    }
    const local = [0, 1, 2].map(o => {
      const d = day(o)
      d.setHours(10, 0, 0, 0)
      return session(d.toISOString())
    })
    expect(focusStreak(local, NOW)).toBe(3)
  })

  it('gives the calendar week, Saturday first, with today marked', () => {
    const week = lastSeven(sessions, NOW)
    expect(week).toHaveLength(7)
    expect(week[0]).toMatchObject({ date: '2026-12-12', label: 'س', future: false })
    expect(week[4]).toMatchObject({ date: '2026-12-16', label: 'ر', today: true })
    expect(week[6]).toMatchObject({ date: '2026-12-18', future: true })
  })

  it('clamps the target percentage', () => {
    expect(pctOf(60, 120)).toBe(50)
    expect(pctOf(500, 120)).toBe(100)
    expect(pctOf(10, 0)).toBe(0)
  })
})

describe('toSession', () => {
  it('turns a finished run into a session with its task', () => {
    const now = Date.now()
    const r = run({ startedAt: now - 25 * 60000, endsAt: now, total: 25 * 60000, taskId: 't1' })
    expect(toSession(r, now)).toMatchObject({ minutes: 25, taskId: 't1', mode: 'focus' })
  })

  it('drops a run shorter than a minute', () => {
    const now = Date.now()
    expect(toSession(run({ startedAt: now - 20000, endsAt: now, total: 20000 }), now)).toBeNull()
  })
})

describe('loadRun', () => {
  it('reads a stored run', () => {
    const r = run({ paused: true })
    expect(loadRun(JSON.stringify(r))).toMatchObject({ paused: true, total: r.total })
  })

  it('drops junk, and a run that ran out long ago', () => {
    expect(loadRun(null)).toBeNull()
    expect(loadRun('{oops')).toBeNull()
    const stale = run({ endsAt: Date.now() - 10 * 60000 })
    expect(loadRun(JSON.stringify(stale))).toBeNull()
  })

  it('keeps a paused run however old it is', () => {
    const paused = run({ paused: true, endsAt: Date.now() - 10 * 60000 })
    expect(loadRun(JSON.stringify(paused))).not.toBeNull()
  })

  it('uses a key that cannot collide with the old app', () => {
    expect(RUN_KEY).toBe('freeway.focus.run')
  })
})

describe('focus hardening', () => {
  it('progress never leaves 0..100 and hours read as hours', () => {
    expect(runProgress(run({ paused: true, remaining: 999999, total: 1000 }))).toBe(0)
    expect(mmss(90 * 60000)).toBe('1:30:00')
    expect(mmss(Number.NaN)).toBe('00:00')
  })

  it('a session just after midnight belongs to that local day', () => {
    const early = session(new Date(2026, 11, 16, 0, 30).toISOString(), 25)
    expect(minutesToday([early], NOW)).toBe(25)
    expect(sessionsToday([early], NOW)).toHaveLength(1)
  })

  it('a stored run with a broken shape is dropped, a good one keeps its break', () => {
    expect(loadRun(JSON.stringify({ endsAt: 'soon', total: 1000 }))).toBeNull()
    expect(loadRun(JSON.stringify(run({ mode: 'nap' as never })))).toBeNull()
    const kept = loadRun(JSON.stringify(run({ paused: true, breakMinutes: 10 })))
    expect(kept?.breakMinutes).toBe(10)
  })
})

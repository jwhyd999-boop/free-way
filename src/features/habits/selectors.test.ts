import { describe, expect, it } from 'vitest'
import type { Habit, HabitLog } from '../../core'
import { bestStreak, habitStat, lastDays, sortHabits, todayTally, weekDays, weeklyBars, weekdayLetter } from './selectors'

const NOW = new Date(2026, 11, 16, 9, 0, 0) // Wednesday 16 Dec 2026, local time

const habit = (id: string, patch: Partial<Habit> = {}): Habit => ({
  id,
  name: id,
  icon: 'heart',
  targetPerWeek: 7,
  archived: false,
  createdAt: '2026-11-01T00:00:00.000Z',
  ...patch
})

const log = (habitId: string, date: string): HabitLog => ({ id: `${habitId}-${date}`, habitId, date })

describe('lastDays', () => {
  it('counts back from today, oldest first', () => {
    expect(lastDays(3, NOW)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16'])
  })
})

describe('weekDays', () => {
  it('runs Saturday to Friday, the same columns as the calendar', () => {
    expect(weekDays(NOW)).toEqual([
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18'
    ])
  })
})

describe('weekdayLetter', () => {
  it('is the one-letter Arabic day the dots use, week starting Saturday', () => {
    expect(weekdayLetter('2026-12-16')).toBe('ر') // Wednesday
    expect(weekdayLetter('2026-12-18')).toBe('ج') // Friday
    expect(weekdayLetter('2026-12-12')).toBe('س') // Saturday, the first column
  })
})

describe('habitStat', () => {
  it('counts a streak that runs up to today', () => {
    const logs = [log('h', '2026-12-14'), log('h', '2026-12-15'), log('h', '2026-12-16')]
    const s = habitStat(habit('h'), logs, NOW)
    expect(s.doneToday).toBe(true)
    expect(s.streak).toBe(3)
    expect(s.weekCount).toBe(3)
  })

  it('keeps the streak alive when today is not ticked yet', () => {
    const logs = [log('h', '2026-12-14'), log('h', '2026-12-15')]
    const s = habitStat(habit('h'), logs, NOW)
    expect(s.doneToday).toBe(false)
    expect(s.streak).toBe(2)
  })

  it('breaks the streak on a missed day', () => {
    const logs = [log('h', '2026-12-12'), log('h', '2026-12-13')]
    expect(habitStat(habit('h'), logs, NOW).streak).toBe(0)
  })

  it('measures the rate over the last thirty days', () => {
    const logs = lastDays(15, NOW).map(d => log('h', d))
    expect(habitStat(habit('h'), logs, NOW).rate).toBe(50)
  })

  it('gives the calendar week, Saturday first, with today marked', () => {
    const s = habitStat(habit('h'), [log('h', '2026-12-16')], NOW)
    expect(s.dots).toHaveLength(7)
    expect(s.dots[0]).toMatchObject({ date: '2026-12-12', letter: 'س' })
    expect(s.dots[4]).toMatchObject({ date: '2026-12-16', today: true, done: true, future: false })
    expect(s.dots[6]).toMatchObject({ date: '2026-12-18', future: true })
  })
})

describe('sortHabits', () => {
  it('puts what is still open today first', () => {
    const habits = [habit('done'), habit('open')]
    const logs = [log('done', '2026-12-16')]
    expect(sortHabits(habits, logs, NOW).map(h => h.id)).toEqual(['open', 'done'])
  })

  it('leaves archived habits out', () => {
    expect(sortHabits([habit('a'), habit('b', { archived: true })], [], NOW).map(h => h.id)).toEqual(['a'])
  })
})

describe('todayTally and bestStreak', () => {
  it('counts how many habits are ticked today', () => {
    const habits = [habit('a'), habit('b'), habit('c', { archived: true })]
    expect(todayTally(habits, [log('a', '2026-12-16')], NOW)).toEqual({ done: 1, total: 2 })
  })

  it('reports the longest run across the habits', () => {
    const habits = [habit('a'), habit('b')]
    const logs = [
      log('a', '2026-12-16'),
      log('b', '2026-12-16'),
      log('b', '2026-12-15'),
      log('b', '2026-12-14')
    ]
    expect(bestStreak(habits, logs, NOW)).toBe(3)
  })
})

describe('weeklyBars', () => {
  it('returns one bar per week, oldest first, capped at 100%', () => {
    const bars = weeklyBars([habit('a', { targetPerWeek: 2 })], [], NOW, 4)
    expect(bars).toHaveLength(4)
    expect(bars[3].label).toBe('الأسبوع ده')
    expect(bars[0].pct).toBe(0)
  })

  it('hits 100% when the weekly target is met', () => {
    const logs = ['2026-12-14', '2026-12-16'].map(d => log('a', d))
    const bars = weeklyBars([habit('a', { targetPerWeek: 2 })], logs, NOW, 1)
    expect(bars[0]).toMatchObject({ pct: 100, done: 2, possible: 2 })
  })
})

describe('scheduled habits', () => {
  // NOW is Wednesday 16 Dec 2026; the habit is due Saturday (6) and Monday (1) only
  const h = { id: 'h', name: 'x', icon: 'heart', targetPerWeek: 2, days: [6, 1], archived: false, createdAt: '2026-01-01' }
  it('is due only on its days', async () => {
    const { isDue } = await import('./selectors')
    expect(isDue(h, '2026-12-14')).toBe(true)
    expect(isDue(h, '2026-12-16')).toBe(false)
    expect(isDue({ ...h, days: undefined }, '2026-12-16')).toBe(true)
  })
  it('keeps the streak across days it is not scheduled for', () => {
    const logs = [log('h', '2026-12-12'), log('h', '2026-12-14')]
    expect(habitStat(h, logs, NOW).streak).toBe(2)
    expect(habitStat({ ...h, days: undefined }, logs, NOW).streak).toBe(0)
  })
  it('drops it from today\'s tally when it is not due', () => {
    expect(todayTally([h], [], NOW)).toEqual({ done: 0, total: 0 })
  })
})

import { bestLongestStreak, longestStreak } from './selectors'

describe('habit history', () => {
  it('the rate only judges days the habit existed', () => {
    const fresh = habit('h', { createdAt: '2026-12-15T08:00:00' })
    const logs = [log('h', '2026-12-15'), log('h', '2026-12-16')]
    expect(habitStat(fresh, logs, NOW).rate).toBe(100)
  })

  it('weekly bars ask nothing of weeks before the habit existed', () => {
    const fresh = habit('h', { targetPerWeek: 7, createdAt: '2026-12-16T08:00:00' })
    const bars = weeklyBars([fresh], [log('h', '2026-12-16')], NOW, 4)
    expect(bars[0].possible).toBe(0)
    expect(bars[3]).toMatchObject({ done: 1, possible: 1, pct: 100 })
  })

  it('remembers the longest run ever, not only the current one', () => {
    const logs = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-12-16'].map(d => log('h', d))
    expect(habitStat(habit('h'), logs, NOW).streak).toBe(1)
    expect(longestStreak(habit('h'), logs, NOW)).toBe(4)
    expect(bestLongestStreak([habit('h')], logs, NOW)).toBe(4)
  })

  it('a habit that is not due today sorts behind one that is', () => {
    const offDay = habit('off', { name: 'أ', days: [6], targetPerWeek: 1 }) // Saturdays only; NOW is Wednesday
    const due = habit('due', { name: 'ب' })
    expect(sortHabits([offDay, due], [], NOW).map(h => h.id)).toEqual(['due', 'off'])
  })
})

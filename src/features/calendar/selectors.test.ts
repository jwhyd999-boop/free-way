import { describe, expect, it } from 'vitest'
import type { CalEvent, Task } from '../../core'
import { busyDays, clock, dayItems, eventTimes, monthMatrix } from './selectors'

const TODAY = new Date('2026-12-16T09:00:00')

const event = (id: string, startAt: string): CalEvent => ({
  id,
  title: id,
  startAt,
  endAt: startAt,
  locked: false
})

const task = (p: Partial<Task>): Task => ({
  id: p.id ?? 't',
  title: p.title ?? 'مهمة',
  description: '',
  status: 'todo',
  priority: 'medium',
  tags: [],
  subtasks: [],
  blockedBy: [],
  createdAt: '',
  updatedAt: '',
  order: 0,
  postponeCount: 0,
  ...p
})

describe('monthMatrix', () => {
  it('starts every week on Saturday', () => {
    const weeks = monthMatrix(2026, 11, TODAY) // December 2026
    expect(weeks[0][0].date).toBe('2026-11-28') // the Saturday before Dec 1 (a Tuesday)
    expect(weeks[0]).toHaveLength(7)
  })

  it('covers the whole month and marks today', () => {
    const weeks = monthMatrix(2026, 11, TODAY)
    const all = weeks.flat()
    const inMonth = all.filter(c => c.inMonth)
    expect(inMonth).toHaveLength(31)
    expect(inMonth[0].date).toBe('2026-12-01')
    expect(inMonth[inMonth.length - 1].date).toBe('2026-12-31')
    expect(all.filter(c => c.isToday).map(c => c.date)).toEqual(['2026-12-16'])
  })

  it('drops a trailing row that belongs entirely to the next month', () => {
    const weeks = monthMatrix(2026, 11, TODAY)
    const last = weeks[weeks.length - 1]
    expect(last.some(c => c.inMonth)).toBe(true)
  })
})

describe('dayItems', () => {
  it('splits the day into events and tasks, in clock order', () => {
    const items = dayItems(
      [event('late', '2026-12-16T18:00:00'), event('early', '2026-12-16T09:00:00'), event('other', '2026-12-17T09:00:00')],
      [task({ id: 'due', dueAt: '2026-12-16T23:59:00' }), task({ id: 'archived', status: 'archived', dueAt: '2026-12-16T10:00:00' })],
      '2026-12-16'
    )
    expect(items.events.map(e => e.id)).toEqual(['early', 'late'])
    expect(items.tasks.map(t => t.id)).toEqual(['due'])
  })
})

describe('busyDays', () => {
  it('collects every day with something on it and skips finished work', () => {
    const days = busyDays(
      [event('e', '2026-12-20T10:00:00')],
      [task({ dueAt: '2026-12-21T10:00:00' }), task({ id: 'd', status: 'done', dueAt: '2026-12-22T10:00:00' })]
    )
    expect([...days].sort()).toEqual(['2026-12-20', '2026-12-21'])
  })
})

describe('clock and eventTimes', () => {
  it('reads a 24h clock as Arabic 12h', () => {
    expect(clock('2026-12-16T13:05:00')).toBe('1:05 م')
    expect(clock('2026-12-16T00:30:00')).toBe('12:30 ص')
  })

  it('builds both ends of an event on the chosen day', () => {
    const { startAt, endAt } = eventTimes('2026-12-16', '14:00', '15:30')
    expect(new Date(startAt).getHours()).toBe(14)
    expect(new Date(endAt).getMinutes()).toBe(30)
    expect(startAt.slice(0, 10)).toBe(endAt.slice(0, 10))
  })
})

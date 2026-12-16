import { describe, expect, it } from 'vitest'
import type { CalEvent, Task } from '../../core'
import { defaultSettings } from '../../core'
import {
  busyDays,
  clock,
  dayItems,
  eventTimes,
  monthMatrix,
  columnFromX,
  minutesFromY,
  occurrencesOf,
  slotBox,
  visibleEvents,
  wallClock,
  zonedToInstant
} from './selectors'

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
    expect(items.events.map(o => o.event.id)).toEqual(['early', 'late'])
    expect(items.tasks.map(t => t.id)).toEqual(['due'])
  })
})

describe('busyDays', () => {
  it('collects every day with something on it and skips finished work', () => {
    const days = busyDays(
      [event('e', '2026-12-20T10:00:00')],
      [task({ dueAt: '2026-12-21T10:00:00' }), task({ id: 'd', status: 'done', dueAt: '2026-12-22T10:00:00' })],
      '2026-12-19',
      '2026-12-23'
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

import { agenda, conflictIds, findConflicts, overlaps, shiftDate, weekOf } from './selectors'

const ev = (id: string, s: string, e: string) => ({ id, title: id, startAt: s, endAt: e, locked: false })

describe('week and agenda', () => {
  it('weekOf runs Saturday to Friday', () => {
    expect(weekOf('2026-12-16')).toEqual(['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'])
  })
  it('shiftDate crosses months', () => {
    expect(shiftDate('2026-12-30', 3)).toBe('2027-01-02')
  })
  it('agenda keeps only days that hold something, in order', () => {
    const a = new Date(2026, 11, 18, 10).toISOString()
    const b = new Date(2026, 11, 20, 10).toISOString()
    const days = agenda([ev('b', b, b), ev('a', a, a)], [], '2026-12-16', 10)
    expect(days.map(d => d.date)).toEqual(['2026-12-18', '2026-12-20'])
  })
})

describe('conflicts', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 16, h, m).toISOString()
  it('an overlap is a conflict, touching is not', () => {
    expect(overlaps({ startAt: at(10), endAt: at(11) }, { startAt: at(10, 30), endAt: at(12) })).toBe(true)
    expect(overlaps({ startAt: at(10), endAt: at(11) }, { startAt: at(11), endAt: at(12) })).toBe(false)
  })
  it('finds what a slot clashes with, ignoring the event being edited', () => {
    const list = [ev('a', at(10), at(11)), ev('b', at(13), at(14))]
    expect(findConflicts(list, { startAt: at(10, 30), endAt: at(12) }).map(e => e.id)).toEqual(['a'])
    expect(findConflicts(list, { startAt: at(10, 30), endAt: at(12) }, 'a')).toEqual([])
  })
  it('marks both sides of a clash', () => {
    const list = [ev('a', at(10), at(11)), ev('b', at(10, 30), at(12)), ev('c', at(15), at(16))]
    expect([...conflictIds(list)].sort()).toEqual(['a', 'b'])
  })
})

describe('recurrence, calendars and zones', () => {
  const ev = (over: Partial<CalEvent>): CalEvent => ({
    id: 'e',
    title: 'موعد',
    startAt: new Date(2026, 11, 16, 10).toISOString(),
    endAt: new Date(2026, 11, 16, 11).toISOString(),
    locked: false,
    ...over
  })

  it('repeats a weekly event on every matching day inside the range', () => {
    const week = ev({ recurrence: { freq: 'weekly', interval: 1 } })
    const out = occurrencesOf(week, '2026-12-14', '2027-01-10')
    expect(out.map(o => o.startAt.slice(0, 10))).toEqual(['2026-12-16', '2026-12-23', '2026-12-30', '2027-01-06'])
    expect(new Set(out.map(o => o.key)).size).toBe(4)
  })

  it('keeps the time of day and stops at the end date', () => {
    const daily = ev({ recurrence: { freq: 'daily', interval: 2, until: '2026-12-20' } })
    const out = occurrencesOf(daily, '2026-12-15', '2026-12-31')
    expect(out.map(o => o.startAt.slice(0, 10))).toEqual(['2026-12-16', '2026-12-18', '2026-12-20'])
    expect(clock(out[0].startAt)).toBe('10:00 ص')
    expect(clock(out[0].endAt)).toBe('11:00 ص')
  })

  it('does not repeat a one-off event, and leaves out what is outside the range', () => {
    expect(occurrencesOf(ev({}), '2026-12-16', '2026-12-16')).toHaveLength(1)
    expect(occurrencesOf(ev({}), '2026-12-17', '2026-12-20')).toHaveLength(0)
  })

  it('hides the events of a switched-off calendar', () => {
    const work = ev({ id: 'w', calendarId: 'work' })
    const mine = ev({ id: 'm' })
    expect(visibleEvents([work, mine], undefined).map(e => e.id)).toEqual(['w', 'm'])
    expect(visibleEvents([work, mine], { ...defaultSettings, hiddenCalendars: ['work'] }).map(e => e.id)).toEqual(['m'])
  })

  it('reads and writes a wall clock in another zone', () => {
    // 10:00 in Dubai is 08:00 in Cairo, and the same instant either way
    const at = zonedToInstant('2026-12-16', '10:00', 'Asia/Dubai')
    expect(wallClock(at, 'Asia/Dubai')).toBe('10:00 ص')
    expect(wallClock(at, 'Africa/Cairo')).toBe('8:00 ص')
    expect(zonedToInstant('2026-12-16', '10:00')).toBe(new Date(2026, 11, 16, 10).toISOString())
  })
})

describe('week grid geometry', () => {
  it('snaps a pointer position to half hours and keeps it inside the day', () => {
    expect(minutesFromY(0)).toBe(7 * 60)
    expect(minutesFromY(56)).toBe(8 * 60)
    expect(minutesFromY(60)).toBe(8 * 60)
    expect(minutesFromY(70)).toBe(8 * 60 + 30)
    expect(minutesFromY(-500)).toBe(7 * 60)
    expect(minutesFromY(5000)).toBe(22 * 60)
  })

  it('reads a column out of a horizontal position', () => {
    expect(columnFromX(0, 700)).toBe(0)
    expect(columnFromX(699, 700)).toBe(6)
    expect(columnFromX(350, 700)).toBe(3)
    expect(columnFromX(50, 0)).toBe(0)
  })

  it('places an occurrence in the grid, and never gives it zero height', () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 16, h, m).toISOString()
    expect(slotBox(at(9), at(10))).toEqual({ top: 2 * 56, height: 56 })
    // a zero-length event still gets half an hour, so it can be seen and grabbed
    expect(slotBox(at(9), at(9)).height).toBe(28)
  })
})

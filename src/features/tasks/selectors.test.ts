import { describe, expect, it } from 'vitest'
import type { Task } from '../../core'
import {
  REMINDER_LABEL,
  blockedLabel,
  blockersOf,
  dueLabel,
  filterTasks,
  groupTasks,
  isBlocked,
  makesLoop,
  reminderFor,
  reminderLead,
  sortTasks,
  taskCounts
} from './selectors'

const NOW = new Date('2026-12-15T14:30:00')

const task = (p: Partial<Task>): Task => ({
  id: p.id ?? 't',
  title: p.title ?? 'مهمة',
  description: '',
  status: 'todo',
  priority: 'medium',
  tags: [],
  subtasks: [],
  blockedBy: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  order: 0,
  postponeCount: 0,
  ...p
})

describe('filterTasks', () => {
  const tasks = [
    task({ id: 'today', dueAt: '2026-12-15T20:00:00' }),
    task({ id: 'overdue', dueAt: '2026-12-13T20:00:00' }),
    task({ id: 'high', priority: 'high', dueAt: '2026-12-25T20:00:00' }),
    task({ id: 'done', status: 'done' }),
    task({ id: 'archived', status: 'archived' }),
    task({ id: 'search-me', title: 'مراجعة عقد' })
  ]

  it('shows open work by default and never archived rows', () => {
    const ids = filterTasks(tasks, 'all', NOW).map(t => t.id)
    expect(ids).not.toContain('done')
    expect(ids).not.toContain('archived')
  })

  it('filters by today, overdue, high priority and done', () => {
    expect(filterTasks(tasks, 'today', NOW).map(t => t.id)).toEqual(['today'])
    expect(filterTasks(tasks, 'overdue', NOW).map(t => t.id)).toEqual(['overdue'])
    expect(filterTasks(tasks, 'high', NOW).map(t => t.id)).toEqual(['high'])
    expect(filterTasks(tasks, 'done', NOW).map(t => t.id)).toEqual(['done'])
  })

  it('searches the title', () => {
    expect(filterTasks(tasks, 'all', NOW, 'عقد').map(t => t.id)).toEqual(['search-me'])
  })
})

describe('sortTasks', () => {
  it('orders by priority, then by due time', () => {
    const sorted = sortTasks([
      task({ id: 'low', priority: 'low' }),
      task({ id: 'high-late', priority: 'high', dueAt: '2026-12-20T10:00:00' }),
      task({ id: 'high-early', priority: 'high', dueAt: '2026-12-16T10:00:00' })
    ])
    expect(sorted.map(t => t.id)).toEqual(['high-early', 'high-late', 'low'])
  })
})

describe('groupTasks', () => {
  it('buckets by day and drops empty groups', () => {
    const groups = groupTasks(
      [
        task({ id: 'late', dueAt: '2026-12-12T10:00:00' }),
        task({ id: 'now', dueAt: '2026-12-15T10:00:00' }),
        task({ id: 'next', dueAt: '2026-12-16T10:00:00' }),
        task({ id: 'week', dueAt: '2026-12-19T10:00:00' }),
        task({ id: 'none' })
      ],
      NOW
    )
    expect(groups.map(g => g.key)).toEqual(['overdue', 'today', 'tomorrow', 'week', 'none'])
  })
})

describe('dueLabel', () => {
  it('reads in human terms', () => {
    expect(dueLabel(task({ dueAt: '2026-12-15T10:00:00' }), NOW)).toBe('النهاردة')
    expect(dueLabel(task({ dueAt: '2026-12-16T10:00:00' }), NOW)).toBe('بكرة')
    expect(dueLabel(task({ dueAt: '2026-12-14T10:00:00' }), NOW)).toBe('امبارح')
    expect(dueLabel(task({ dueAt: '2026-12-10T10:00:00' }), NOW)).toBe('متأخر 5 يوم')
    expect(dueLabel(task({ dueAt: '2026-12-18T10:00:00' }), NOW)).toBe('18 ديسمبر')
    expect(dueLabel(task({}), NOW)).toBe('')
  })
})

describe('taskCounts', () => {
  it('counts open work due up to today', () => {
    const c = taskCounts(
      [
        task({ id: 'a', dueAt: '2026-12-15T10:00:00' }),
        task({ id: 'b', dueAt: '2026-12-30T10:00:00' }),
        task({ id: 'c', status: 'done' })
      ],
      NOW
    )
    expect(c.total).toBe(3)
    expect(c.open).toBe(1)
  })
})

import { nextDue } from './selectors'

describe('nextDue', () => {
  const now = new Date('2026-12-16T09:00:00')
  it('adds one step for each kind', () => {
    const at = '2026-12-16T10:00:00'
    expect(nextDue(at, { freq: 'daily', interval: 1 }, now)?.slice(0, 10)).toBe(new Date('2026-12-17T10:00:00').toISOString().slice(0, 10))
    expect(new Date(nextDue(at, { freq: 'weekly', interval: 1 }, now)!).getDate()).toBe(23)
    expect(new Date(nextDue(at, { freq: 'monthly', interval: 1 }, now)!).getMonth()).toBe(0)
  })
  it('clamps the end of the month', () => {
    const next = new Date(nextDue('2027-01-31T10:00:00', { freq: 'monthly', interval: 1 }, new Date('2027-01-31T09:00:00'))!)
    expect([next.getMonth(), next.getDate()]).toEqual([1, 28])
  })
  it('never lands in the past after a long delay', () => {
    const next = new Date(nextDue('2026-12-01T10:00:00', { freq: 'daily', interval: 1 }, now)!)
    expect(next.getDate()).toBe(16)
  })
  it('stops after the end date', () => {
    expect(nextDue('2026-12-16T10:00:00', { freq: 'daily', interval: 1, until: '2026-12-16' }, now)).toBeNull()
  })
})

import { localDay, shiftReminder } from './selectors'

describe('search and local days', () => {
  it('matches Arabic however the hamza was typed, across words', () => {
    const list = [task({ id: 'a', title: 'مراجعة أفكار الشهر', tags: ['شغل'] })]
    expect(filterTasks(list, 'all', NOW, 'افكار شغل').map(t => t.id)).toEqual(['a'])
    expect(filterTasks(list, 'all', NOW, 'افكار فلوس')).toEqual([])
  })

  it('reads a task due just after midnight as that local day', () => {
    const due = new Date(2026, 11, 15, 0, 30).toISOString()
    expect(localDay(due)).toBe('2026-12-15')
    expect(localDay('2026-12-15')).toBe('2026-12-15')
    expect(localDay('junk')).toBeUndefined()
    expect(filterTasks([task({ id: 'x', dueAt: due })], 'today', NOW)).toHaveLength(1)
  })

  it('puts pinned tasks first', () => {
    const sorted = sortTasks([
      task({ id: 'high', priority: 'critical' }),
      task({ id: 'pin', priority: 'low', pinned: true })
    ])
    expect(sorted.map(t => t.id)).toEqual(['pin', 'high'])
  })

  it('shows the year when the due date is not this year', () => {
    expect(dueLabel(task({ dueAt: '2027-01-05T10:00:00' }), NOW)).toBe('5 يناير 2027')
  })
})

describe('nextDue over long delays', () => {
  it('jumps a daily task left for over a year straight to today', () => {
    const next = nextDue('2025-01-01T10:00:00', { freq: 'daily', interval: 1 }, new Date('2026-12-16T09:00:00'))
    expect(localDay(next ?? undefined)).toBe('2026-12-16')
  })

  it('keeps a monthly series anchored on its day of month', () => {
    const next = nextDue('2026-01-31T10:00:00', { freq: 'monthly', interval: 1 }, new Date('2026-06-15T09:00:00'))
    const d = new Date(next!)
    expect([d.getMonth(), d.getDate()]).toEqual([5, 30])
  })

  it('refuses a broken due date', () => {
    expect(nextDue('junk', { freq: 'daily', interval: 1 }, NOW)).toBeNull()
  })
})

describe('dependencies and reminders', () => {
  it('a task never blocks itself, and duplicates count once', () => {
    const a = task({ id: 'a', blockedBy: ['a', 'b', 'b'] })
    const b = task({ id: 'b', title: 'الأولى' })
    expect(blockersOf(a, [a, b]).map(t => t.id)).toEqual(['b'])
    expect(isBlocked(a, [a, b])).toBe(true)
    expect(blockedLabel(a, [a, b])).toBe('متوقف على الأولى')
    expect(makesLoop(a, 'a', [a, b])).toBe(true)
  })

  it('moving the due date moves the reminder by the same distance', () => {
    const moved = shiftReminder('2026-12-15T20:00:00', '2026-12-16T20:00:00', '2026-12-15T19:00:00')
    expect(new Date(moved!).getDate()).toBe(16)
    expect(new Date(moved!).getHours()).toBe(19)
    expect(shiftReminder('2026-12-15T20:00:00', undefined, '2026-12-15T19:00:00')).toBeUndefined()
  })

  it('reminder leads round-trip', () => {
    const due = '2026-12-15T20:00:00.000Z'
    expect(reminderLead({ dueAt: due, reminderAt: reminderFor(due, 'h1') })).toBe('h1')
    expect(REMINDER_LABEL.m10).toContain('١٠')
  })
})

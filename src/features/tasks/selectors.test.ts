import { describe, expect, it } from 'vitest'
import type { Task } from '../../core'
import { dueLabel, filterTasks, groupTasks, sortTasks, taskCounts } from './selectors'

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

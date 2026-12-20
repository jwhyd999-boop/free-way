import { describe, expect, it } from 'vitest'
import type { Task, CalEvent, Habit, HabitLog } from '../../core'
import type { MoneyAccount, Txn } from '../../money'
import {
  dayStats,
  greeting,
  habitsToday,
  moneyToday,
  moveWidget,
  nextTask,
  orderWidgets,
  timeLabel,
  timeline,
  widgetsPatch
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

describe('greeting', () => {
  it('changes with the hour', () => {
    expect(greeting(new Date('2026-12-15T08:00:00'))).toBe('صباح الخير')
    expect(greeting(new Date('2026-12-15T14:00:00'))).toBe('نهارك سعيد')
    expect(greeting(new Date('2026-12-15T21:00:00'))).toBe('مساء الخير')
  })
})

describe('timeLabel', () => {
  it('reads a 24h clock as Arabic 12h', () => {
    expect(timeLabel('2026-12-15T16:30:00')).toBe('4:30 م')
    expect(timeLabel('2026-12-15T09:05:00')).toBe('9:05 ص')
    expect(timeLabel('2026-12-15T00:15:00')).toBe('12:15 ص')
  })
})

describe('dayStats', () => {
  it('counts what is due today, what is overdue, and what was finished today', () => {
    const tasks = [
      task({ id: 'a', dueAt: '2026-12-15T18:00:00' }),
      task({ id: 'b', dueAt: '2026-12-14T18:00:00' }),
      task({ id: 'c', status: 'done', dueAt: '2026-12-15T10:00:00', completedAt: '2026-12-15T11:00:00' }),
      task({ id: 'd', status: 'archived' }),
      task({ id: 'e', dueAt: '2026-12-20T18:00:00' })
    ]
    const s = dayStats(tasks, NOW)
    expect(s.done).toBe(1)
    expect(s.remaining).toBe(1)
    expect(s.overdue).toBe(1)
    expect(s.pct).toBe(50)
  })

  it('is all zero on an empty day', () => {
    expect(dayStats([], NOW)).toEqual({ done: 0, remaining: 0, overdue: 0, pct: 0 })
  })

  it('ignores a task finished on another day', () => {
    const s = dayStats([task({ status: 'done', completedAt: '2026-12-10T10:00:00' })], NOW)
    expect(s.done).toBe(0)
  })
})

describe('nextTask', () => {
  it('puts overdue before today, and priority before a later due time', () => {
    const overdueLow = task({ id: 'overdue-low', dueAt: '2026-12-14T09:00:00', priority: 'low' })
    const todayHigh = task({ id: 'today-high', dueAt: '2026-12-15T20:00:00', priority: 'high' })
    const todayMedium = task({ id: 'today-medium', dueAt: '2026-12-15T09:00:00', priority: 'medium' })
    expect(nextTask([todayMedium, todayHigh, overdueLow], NOW)?.id).toBe('overdue-low')
    expect(nextTask([todayMedium, todayHigh], NOW)?.id).toBe('today-high')
  })

  it('never picks a done or archived task, and returns null when nothing is open', () => {
    const done = task({ id: 'd', status: 'done' })
    const archived = task({ id: 'a', status: 'archived' })
    expect(nextTask([done, archived], NOW)).toBeNull()
  })
})

describe('timeline', () => {
  it('merges timed tasks and events in clock order, and drops untimed tasks', () => {
    const tasks = [
      task({ id: 'late', title: 'مراجعة', startAt: '2026-12-15T16:30:00', estimateMin: 45 }),
      task({ id: 'untimed', title: 'من غير وقت' })
    ]
    const events: CalEvent[] = [
      { id: 'e1', title: 'اجتماع', startAt: '2026-12-15T10:00:00', endAt: '2026-12-15T10:30:00', locked: false }
    ]
    const items = timeline(tasks, events, NOW)
    expect(items.map(i => i.id)).toEqual(['e1', 'late'])
    expect(items[1].meta).toBe('45 دقيقة')
  })

  it('leaves out a different day', () => {
    const tasks = [task({ id: 'x', startAt: '2026-12-16T10:00:00' })]
    expect(timeline(tasks, [], NOW)).toHaveLength(0)
  })
})

describe('habitsToday', () => {
  it('reports today and the 7-day ring', () => {
    const habits: Habit[] = [
      { id: 'h1', name: 'مياه', icon: 'droplet', targetPerWeek: 7, archived: false, createdAt: '' }
    ]
    const logs: HabitLog[] = [
      { id: 'l1', habitId: 'h1', date: '2026-12-15' },
      { id: 'l2', habitId: 'h1', date: '2026-12-14' },
      { id: 'l3', habitId: 'h1', date: '2026-12-11' }
    ]
    const rows = habitsToday(habits, logs, NOW)
    expect(rows[0].done).toBe(true)
    expect(rows[0].pct).toBe(43) // 3 of the last 7 days
  })
})

describe('moneyToday', () => {
  it('sums today only, and transfers do not count as spending', () => {
    const accounts: MoneyAccount[] = [
      { id: 'a1', name: 'كاش', kind: 'cash', start: 1000, createdAt: '' },
      { id: 'a2', name: 'بنك', kind: 'bank', start: 0, createdAt: '' }
    ]
    const txns: Txn[] = [
      { id: '1', accountId: 'a1', kind: 'out', amount: 120, category: 'أكل', at: '2026-12-15T12:00:00' },
      { id: '2', accountId: 'a1', kind: 'in', amount: 500, category: 'دخل', at: '2026-12-15T09:00:00' },
      { id: '3', accountId: 'a1', toAccountId: 'a2', kind: 'move', amount: 200, category: 'تحويل', at: '2026-12-15T10:00:00' },
      { id: '4', accountId: 'a1', kind: 'out', amount: 999, category: 'أكل', at: '2026-12-14T12:00:00' }
    ]
    const m = moneyToday(accounts, txns, NOW)
    expect(m.spent).toBe(120)
    expect(m.earned).toBe(500)
    // 1000 opening - 120 + 500 - 999 (the Dec 14 expense still counts in a balance)
    expect(m.balance).toBe(381)
  })
})

describe('widgets', () => {
  it('keeps the stored order, drops ids this build does not know, and adds the new ones', () => {
    const rows = orderWidgets([
      { id: 'money', hidden: true },
      { id: 'ancient', hidden: false },
      { id: 'hero', hidden: false }
    ])
    expect(rows.map(r => r.id)).toEqual(['money', 'hero', 'progress', 'plan', 'habits'])
    expect(rows.find(r => r.id === 'money')?.hidden).toBe(true)
    expect(rows.find(r => r.id === 'plan')?.hidden).toBe(false)
  })

  it('gives the full list in order when nothing is stored', () => {
    expect(orderWidgets().map(r => r.id)).toEqual(['hero', 'progress', 'plan', 'habits', 'money'])
  })

  it('moves a widget one place, and refuses to move past the ends', () => {
    const rows = orderWidgets()
    expect(moveWidget(rows, 'plan', -1).map(r => r.id).slice(0, 3)).toEqual(['hero', 'plan', 'progress'])
    expect(moveWidget(rows, 'hero', -1).map(r => r.id)).toEqual(rows.map(r => r.id))
    expect(moveWidget(rows, 'money', 1).map(r => r.id)).toEqual(rows.map(r => r.id))
  })

  it('writes back only what settings needs', () => {
    expect(widgetsPatch(orderWidgets())).toEqual([
      { id: 'hero', hidden: false },
      { id: 'progress', hidden: false },
      { id: 'plan', hidden: false },
      { id: 'habits', hidden: false },
      { id: 'money', hidden: false }
    ])
  })
})

describe('today plan and hero', () => {
  it('a recurring event is on the plan on its occurrence day', () => {
    const weekly: CalEvent = {
      id: 'w',
      title: 'اجتماع',
      startAt: new Date(2026, 11, 8, 10).toISOString(),
      endAt: new Date(2026, 11, 8, 11).toISOString(),
      locked: false,
      recurrence: { freq: 'weekly', interval: 1 }
    }
    const items = timeline([], [weekly], NOW)
    expect(items.map(i => i.title)).toEqual(['اجتماع'])
  })

  it('the hero never leads with a blocked task while another can start', () => {
    const blocked = task({ id: 'blocked', priority: 'critical', blockedBy: ['other'] })
    const other = task({ id: 'other', priority: 'low' })
    expect(nextTask([blocked, other], NOW)?.id).toBe('other')
  })

  it('a task starting today counts as remaining', () => {
    const s = dayStats([task({ id: 's', startAt: '2026-12-15T09:00:00' })], NOW)
    expect(s.remaining).toBe(1)
  })

  it('off-day and archived habits stay off the today card', () => {
    const habits: Habit[] = [
      { id: 'off', name: 'سبت بس', icon: 'x', targetPerWeek: 1, days: [6], archived: false, createdAt: '' },
      { id: 'gone', name: 'قديمة', icon: 'x', targetPerWeek: 7, archived: true, createdAt: '' },
      { id: 'on', name: 'مياه', icon: 'x', targetPerWeek: 7, archived: false, createdAt: '' }
    ]
    expect(habitsToday(habits, [], NOW).map(h => h.id)).toEqual(['on'])
  })
})

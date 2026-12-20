import { describe, expect, it } from 'vitest'
import type { Project, Task } from '../../core'
import {
  BOARD_TEMPLATES,
  DEFAULT_COLUMNS,
  activityText,
  boardProgress,
  boardTemplatesOf,
  cardsOf,
  columnsOf,
  insertBefore,
  overLimit
} from './selectors'

const project = (p: Partial<Project> = {}): Project => ({
  id: 'p1',
  name: 'شغل',
  emoji: '',
  color: '',
  description: '',
  columns: [],
  archived: false,
  createdAt: '',
  ...p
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

describe('columnsOf', () => {
  it('falls back to the three default columns for a board with none', () => {
    expect(columnsOf(project()).map(c => c.title)).toEqual(['لازم', 'شغال', 'خلص'])
    expect(columnsOf(undefined)).toBe(DEFAULT_COLUMNS)
  })

  it('keeps the board own columns when it has them', () => {
    const cols = columnsOf(project({ columns: [{ id: 'a', title: 'بكرة', status: 'todo' }] }))
    expect(cols).toEqual([{ id: 'a', title: 'بكرة', status: 'todo' }])
  })
})

describe('cardsOf', () => {
  it('takes only this board cards in this column, in order', () => {
    const tasks = [
      task({ id: 'b', projectId: 'p1', status: 'doing', order: 2 }),
      task({ id: 'a', projectId: 'p1', status: 'doing', order: 1 }),
      task({ id: 'other', projectId: 'p2', status: 'doing' }),
      task({ id: 'todo', projectId: 'p1', status: 'todo' })
    ]
    expect(cardsOf('p1', tasks, 'doing').map(t => t.id)).toEqual(['a', 'b'])
  })
})

describe('boardProgress', () => {
  it('counts finished cards against everything that is not archived', () => {
    const tasks = [
      task({ id: '1', projectId: 'p1', status: 'done' }),
      task({ id: '2', projectId: 'p1', status: 'todo' }),
      task({ id: '3', projectId: 'p1', status: 'doing' }),
      task({ id: '4', projectId: 'p1', status: 'archived' }),
      task({ id: '5', projectId: 'p2', status: 'done' })
    ]
    expect(boardProgress('p1', tasks)).toEqual({ done: 1, total: 3, pct: 33 })
  })
})

describe('overLimit', () => {
  it('flags a column that is past its WIP limit', () => {
    const col = { id: 'doing', title: 'شغال', status: 'doing' as const, limit: 2 }
    expect(overLimit(col, [task({}), task({})])).toBe(false)
    expect(overLimit(col, [task({}), task({}), task({})])).toBe(true)
    expect(overLimit({ ...col, limit: undefined }, [task({}), task({}), task({})])).toBe(false)
  })
})

describe('insertBefore', () => {
  it('takes the card out of where it was and puts it right above the one it was dropped on', () => {
    expect(insertBefore(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b'])
    expect(insertBefore(['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'a', 'c'])
    expect(insertBefore(['a', 'b', 'c'], 'b', 'c')).toEqual(['a', 'b', 'c'])
  })

  it('lands at the end when there is no card to sit above', () => {
    expect(insertBefore(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a'])
    expect(insertBefore(['a', 'b'], 'z', null)).toEqual(['a', 'b', 'z'])
  })

  it('lands at the end when the target is not in the list', () => {
    expect(insertBefore(['a', 'b'], 'a', 'gone')).toEqual(['b', 'a'])
  })
})

describe('templates and history', () => {
  it('offers the built-in shapes, then the ones the user saved', () => {
    expect(BOARD_TEMPLATES.map(t => t.name)).toEqual(['مشروع', 'سبرنت', 'محتوى'])
    const all = boardTemplatesOf([{ id: 'x', name: 'بوردنا', columns: DEFAULT_COLUMNS }])
    expect(all.map(t => t.name)).toEqual(['مشروع', 'سبرنت', 'محتوى', 'بوردنا'])
  })

  it('reads a history row as a sentence', () => {
    expect(activityText({ kind: 'done', title: 'شاشة', from: 'doing', to: 'done' })).toBe('«شاشة» خلصت (شغال ← خلص)')
    expect(activityText({ kind: 'moved', title: 'شاشة', from: 'todo', to: 'doing' })).toBe('«شاشة» اتنقلت (لازم ← شغال)')
    expect(activityText({ kind: 'reopened', title: 'شاشة', from: 'done', to: 'todo' })).toBe('«شاشة» رجعت شغل (خلص ← لازم)')
    expect(activityText({ kind: 'board', title: 'سبرنت' })).toBe('البورد «سبرنت»')
    expect(activityText({ kind: 'columns', title: '4' })).toBe('الأعمدة اتظبطت (4)')
  })
})

import { hiddenCards, sanitizeColumns } from './selectors'

describe('column hygiene', () => {
  it('drops a second column holding the same status, so cards never render twice', () => {
    const cols = columnsOf(
      project({
        columns: [
          { id: 'a', title: 'لازم', status: 'todo' },
          { id: 'b', title: 'عمود جديد', status: 'todo' },
          { id: 'c', title: 'خلص', status: 'done' }
        ]
      })
    )
    expect(cols.map(c => c.id)).toEqual(['a', 'c'])
  })

  it('sanitises limits and empty titles', () => {
    expect(sanitizeColumns([{ id: 'x', title: ' ', status: 'doing', limit: 0 }])).toEqual([
      { id: 'x', title: 'شغال', status: 'doing' }
    ])
    expect(sanitizeColumns([{ id: 'x', title: 'شغال', status: 'doing', limit: 2.9 }])[0].limit).toBe(2)
  })

  it('names the cards no column can hold', () => {
    const tasks = [
      task({ id: 'w', projectId: 'p1', status: 'waiting' }),
      task({ id: 't', projectId: 'p1', status: 'todo' })
    ]
    expect(hiddenCards('p1', tasks, DEFAULT_COLUMNS).map(t => t.id)).toEqual(['w'])
  })

  it('a saved template cannot shadow a built-in id or carry no columns', () => {
    const all = boardTemplatesOf([
      { id: 'project', name: 'نسخة', columns: DEFAULT_COLUMNS },
      { id: 'empty', name: 'فاضي', columns: [] }
    ])
    expect(new Set(all.map(t => t.id)).size).toBe(all.length)
    expect(all.map(t => t.name)).not.toContain('فاضي')
  })

  it('history without a route has no empty parentheses', () => {
    expect(activityText({ kind: 'moved', title: 'شاشة' })).toBe('«شاشة» اتنقلت')
  })
})

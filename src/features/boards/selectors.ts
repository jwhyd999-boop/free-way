/* ============================================================
   FREE WAY — board selectors
   A board is a project: its columns map a title to a task status,
   and a card is a task in that status. Nothing new to store, so
   the old data keeps working.
   ============================================================ */
import type { Project, Status, Task } from '../../core'

export interface BoardColumn {
  id: string
  title: string
  status: Status
  /** work in progress limit: a column that can only hold so much */
  limit?: number
}

export const DEFAULT_COLUMNS: BoardColumn[] = [
  { id: 'todo', title: 'لازم', status: 'todo' },
  { id: 'doing', title: 'شغال', status: 'doing', limit: 3 },
  { id: 'done', title: 'خلص', status: 'done' }
]

export function columnsOf(project: Project | undefined): BoardColumn[] {
  const cols = project?.columns ?? []
  if (cols.length === 0) return DEFAULT_COLUMNS
  return cols.map(c => ({ id: c.id, title: c.title, status: c.status, limit: c.limit }))
}

export function cardsOf(projectId: string, tasks: Task[], status: Status): Task[] {
  return tasks
    .filter(t => t.projectId === projectId && t.status === status)
    .sort((a, b) => a.order - b.order)
}

export interface BoardProgress {
  done: number
  total: number
  pct: number
}

export function boardProgress(projectId: string, tasks: Task[]): BoardProgress {
  const mine = tasks.filter(t => t.projectId === projectId && t.status !== 'archived')
  const done = mine.filter(t => t.status === 'done').length
  return { done, total: mine.length, pct: mine.length === 0 ? 0 : Math.round((done / mine.length) * 100) }
}

/**
 * The list a card lands in: the dragged card taken out of where it was, then
 * put back right above the card it was dropped on. No target means the end.
 */
export function insertBefore(ids: string[], draggedId: string, beforeId: string | null): string[] {
  const rest = ids.filter(id => id !== draggedId)
  if (!beforeId) return [...rest, draggedId]
  const at = rest.indexOf(beforeId)
  if (at < 0) return [...rest, draggedId]
  return [...rest.slice(0, at), draggedId, ...rest.slice(at)]
}

/** A column over its limit is a signal, not a block: the board says so and moves on. */
export const overLimit = (column: BoardColumn, cards: Task[]): boolean =>
  column.limit !== undefined && cards.length > column.limit

export const STATUS_TITLE: Record<Status, string> = {
  inbox: 'وارد',
  todo: 'لازم',
  doing: 'شغال',
  waiting: 'مستني',
  done: 'خلص',
  archived: 'مؤرشف'
}

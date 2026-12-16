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

/* ---------- templates ---------- */
export interface BoardTemplateInfo {
  id: string
  name: string
  columns: BoardColumn[]
}

/** Three shapes that cover most work, offered when a board is created. */
export const BOARD_TEMPLATES: BoardTemplateInfo[] = [
  { id: 'project', name: 'مشروع', columns: DEFAULT_COLUMNS },
  {
    id: 'sprint',
    name: 'سبرنت',
    columns: [
      { id: 's-todo', title: 'متراكم', status: 'todo' },
      { id: 's-doing', title: 'شغال', status: 'doing', limit: 2 },
      { id: 's-wait', title: 'مراجعة', status: 'waiting' },
      { id: 's-done', title: 'خلص', status: 'done' }
    ]
  },
  {
    id: 'content',
    name: 'محتوى',
    columns: [
      { id: 'c-idea', title: 'أفكار', status: 'inbox' },
      { id: 'c-write', title: 'كتابة', status: 'doing' },
      { id: 'c-done', title: 'منشور', status: 'done' }
    ]
  }
]

/** The shapes a new board can start from: the built-ins, then the ones the user saved. */
export function boardTemplatesOf(stored?: { id: string; name: string; columns: BoardColumn[] }[]): BoardTemplateInfo[] {
  const mine = (stored ?? []).map(t => ({ id: t.id, name: t.name, columns: t.columns }))
  return [...BOARD_TEMPLATES, ...mine]
}

/* ---------- history ---------- */
/** A history row as a sentence a person can read. */
export function activityText(a: { kind: string; title: string; from?: Status; to?: Status }): string {
  const from = a.from ? STATUS_TITLE[a.from] : ''
  const to = a.to ? STATUS_TITLE[a.to] : ''
  if (a.kind === 'board') return `البورد «${a.title}»`
  if (a.kind === 'columns') return `الأعمدة اتظبطت (${a.title})`
  if (a.kind === 'done') return `«${a.title}» خلصت (${from} ← ${to})`
  if (a.kind === 'reopened') return `«${a.title}» رجعت شغل (${from} ← ${to})`
  return `«${a.title}» اتنقلت (${from} ← ${to})`
}

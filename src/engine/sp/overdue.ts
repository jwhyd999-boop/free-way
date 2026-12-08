/* Ported from Super Productivity (MIT) — src/app/features/tasks/util/is-task-overdue.ts
   https://github.com/johannesjo/super-productivity
   See THIRD_PARTY_NOTICES.md. */
import { isDBDateStr, dateStrToUtcDate } from './date'
import type { SpTaskLike } from './task'

/** Logical start-of-today in ms: local midnight of `todayStr` plus the start-of-day offset. */
export const getLogicalTodayStartMs = (todayStr: string, startOfNextDayDiffMs: number): number => {
  const today = dateStrToUtcDate(todayStr)
  today.setHours(0, 0, 0, 0)
  return today.getTime() + startOfNextDayDiffMs
}

/** Overdue against a precomputed logical start-of-today threshold. */
export const isTaskOverdueByThreshold = (
  task: Pick<SpTaskLike, 'dueDay' | 'dueWithTime'>,
  todayStr: string,
  todayStartMs: number,
): boolean =>
  !!(
    (task.dueDay && isDBDateStr(task.dueDay) && task.dueDay < todayStr) ||
    (task.dueWithTime && task.dueWithTime < todayStartMs)
  )

/** Is the task's due date before the logical "today"? */
export const isTaskOverdue = (
  task: Pick<SpTaskLike, 'dueDay' | 'dueWithTime'>,
  todayStr: string,
  startOfNextDayDiffMs: number,
): boolean =>
  isTaskOverdueByThreshold(task, todayStr, getLogicalTodayStartMs(todayStr, startOfNextDayDiffMs))

/** A task with no plan date whose deadline has passed. A plan date always wins. */
export const isTaskDeadlineMissedUnplanned = (
  task: Pick<SpTaskLike, 'dueDay' | 'dueWithTime' | 'deadlineDay' | 'deadlineWithTime'>,
  todayStr: string,
  todayStartMs: number,
): boolean =>
  !task.dueDay &&
  !task.dueWithTime &&
  !!(
    (task.deadlineDay && isDBDateStr(task.deadlineDay) && task.deadlineDay < todayStr) ||
    (task.deadlineWithTime && task.deadlineWithTime < todayStartMs)
  )

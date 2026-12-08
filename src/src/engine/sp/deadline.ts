/* Ported from Super Productivity (MIT) — is-deadline-approaching.ts / is-deadline-overdue.ts
   https://github.com/johannesjo/super-productivity
   See THIRD_PARTY_NOTICES.md. */
import { getDbDateStr, isDBDateStr, MS_PER_DAY } from './date'
import type { SpTaskLike } from './task'

const APPROACHING_DAYS = 2

const dayNumFromDbStr = (dbDateStr: string): number => {
  const [year, month, day] = dbDateStr.split('-').map(Number)
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY)
}

export const isDeadlineApproaching = (task: SpTaskLike, todayStr: string, now = Date.now()): boolean => {
  if (task.isDone) return false
  const todayDayNum = dayNumFromDbStr(todayStr)
  if (task.deadlineWithTime) {
    if (task.deadlineWithTime < now) return false
    return dayNumFromDbStr(getDbDateStr(task.deadlineWithTime)) - todayDayNum <= APPROACHING_DAYS
  }
  if (task.deadlineDay && isDBDateStr(task.deadlineDay)) {
    if (task.deadlineDay < todayStr) return false
    return dayNumFromDbStr(task.deadlineDay) - todayDayNum <= APPROACHING_DAYS
  }
  return false
}

export const isDeadlineOverdue = (task: SpTaskLike, todayStr: string, now = Date.now()): boolean => {
  if (task.isDone) return false
  if (task.deadlineWithTime) return task.deadlineWithTime < now
  if (task.deadlineDay && isDBDateStr(task.deadlineDay)) return task.deadlineDay < todayStr
  return false
}

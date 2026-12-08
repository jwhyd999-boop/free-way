/* FREE WAY scheduling engine.
   The date, overdue, deadline, conflict, capacity, progress and reminder rules in
   ./sp are ports of Super Productivity (MIT). This file adapts FREE WAY's own
   Task model to them so the app runs the upstream rules instead of lookalikes.
   See THIRD_PARTY_NOTICES.md and docs/INTEGRATION.md. */
import type { Settings, Task } from '../core'
import { getDbDateStr } from './sp/date'
import { getLogicalTodayStartMs, isTaskOverdue, isTaskDeadlineMissedUnplanned } from './sp/overdue'
import { isDeadlineApproaching, isDeadlineOverdue } from './sp/deadline'
import { calculateAvailableHours, getTimeConflictTaskIds, isTaskOutsideWorkHours } from './sp/schedule'
import { getSubTaskProgress, sumSubTaskTimeLeft } from './sp/progress'
import { millisecondsDiffToRemindOption, remindOptionToMilliseconds, type ReminderOption } from './sp/reminder'
import type { ScheduleConfig, SpTaskLike } from './sp/task'

export type { ReminderOption } from './sp/reminder'
export { getDbDateStr, getDbDateStrWithOffset, formatClock, MS_PER_DAY } from './sp/date'
export { buildDayWindow, calculateAvailableHours, getScheduledTaskInterval } from './sp/schedule'

/** FREE WAY treats midnight as the day boundary; the port keeps the hook so a
    custom start-of-day can be added without touching the ported rules. */
export const DAY_START_OFFSET_MS = 0

export const todayStr = (now: Date = new Date()): string => getDbDateStr(now)

export const toSpTask = (t: Task): SpTaskLike & { dueWithTime?: number } => ({
  id: t.id,
  isDone: t.status === 'done' || t.status === 'archived',
  dueDay: t.dueAt ? getDbDateStr(new Date(t.dueAt).getTime()) : undefined,
  dueWithTime: t.dueAt ? new Date(t.dueAt).getTime() : undefined,
  timeEstimate: Math.max(0, (t.estimateMin ?? 0) * 60000),
  timeSpent: Math.max(0, (t.actualMin ?? 0) * 60000),
  subTasks: t.subtasks.map(s => ({ id: s.id, isDone: s.done, timeEstimate: 0, timeSpent: 0 })),
})

export const scheduleConfigFrom = (s: Settings): ScheduleConfig => ({
  isWorkStartEndEnabled: true,
  workStart: s.workStart,
  workEnd: s.workEnd,
})

/** Upstream overdue rule, against the logical start of today. */
export const taskIsOverdue = (t: Task, now: Date = new Date()): boolean =>
  isTaskOverdue(toSpTask(t), todayStr(now), DAY_START_OFFSET_MS)

export const overdueTaskIds = (tasks: Task[], now: Date = new Date()): Set<string> => {
  const today = todayStr(now)
  const threshold = getLogicalTodayStartMs(today, DAY_START_OFFSET_MS)
  const ids = new Set<string>()
  for (const t of tasks) {
    const sp = toSpTask(t)
    if (isTaskOverdue(sp, today, DAY_START_OFFSET_MS) || isTaskDeadlineMissedUnplanned(sp, today, threshold)) {
      ids.add(t.id)
    }
  }
  return ids
}

/** Tasks whose scheduled slots collide. */
export const conflictTaskIds = (tasks: Task[], now: Date = new Date()): Set<string> =>
  getTimeConflictTaskIds(
    tasks.map(toSpTask).filter((t): t is SpTaskLike & { dueWithTime: number } => typeof t.dueWithTime === 'number'),
    null,
    now.getTime(),
  )

export const taskOutsideWorkHours = (t: Task, settings: Settings, now: Date = new Date()): boolean =>
  isTaskOutsideWorkHours(toSpTask(t), scheduleConfigFrom(settings), null, now.getTime())

/** Free working minutes in a day, before meetings are subtracted. */
export const availableMinutes = (settings: Settings, day: string): number =>
  Math.round(calculateAvailableHours(day, scheduleConfigFrom(settings)) / 60000)

/** Minutes still outstanding on a task: subtask work if it has subtasks, else estimate minus spent. */
export const remainingMinutes = (t: Task): number => {
  const sp = toSpTask(t)
  if (sp.subTasks?.length) return Math.round(sumSubTaskTimeLeft(sp.subTasks) / 60000)
  return Math.round(Math.max(0, sp.timeEstimate - sp.timeSpent) / 60000)
}

export const subTaskProgress = (t: Task) => getSubTaskProgress(toSpTask(t).subTasks)

export const deadlineState = (t: Task, now: Date = new Date()): 'none' | 'approaching' | 'overdue' => {
  const sp = toSpTask(t)
  const today = todayStr(now)
  if (isDeadlineOverdue(sp, today, now.getTime())) return 'overdue'
  if (isDeadlineApproaching(sp, today, now.getTime())) return 'approaching'
  return 'none'
}

/** Reminder timestamp for a due date and a lead option. */
export const reminderAtFor = (dueAt: string | undefined, lead: ReminderOption): number | undefined => {
  if (!dueAt) return undefined
  return remindOptionToMilliseconds(new Date(dueAt).getTime(), lead)
}

export const leadForReminder = (dueAt: string | undefined, reminderAt: string | undefined): ReminderOption => {
  if (!dueAt) return 'doNotRemind'
  return millisecondsDiffToRemindOption(
    new Date(dueAt).getTime(),
    reminderAt ? new Date(reminderAt).getTime() : undefined,
  )
}

export const REMINDER_LEADS: { id: ReminderOption; ar: string; en: string }[] = [
  { id: 'm5', ar: 'قبلها ٥ دقايق', en: '5 min before' },
  { id: 'm10', ar: 'قبلها ١٠ دقايق', en: '10 min before' },
  { id: 'm30', ar: 'قبلها نص ساعة', en: '30 min before' },
  { id: 'h1', ar: 'قبلها ساعة', en: '1 hour before' },
  { id: 'atStart', ar: 'في ميعادها', en: 'At the time' },
]

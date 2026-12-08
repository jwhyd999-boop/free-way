/* Ported from Super Productivity (MIT) — get-scheduled-task-interval.ts,
   get-time-conflict-task-ids.ts, is-task-outside-work-hours.ts,
   planner/util/calculate-available-hours.ts, planner/util/build-day-window.ts
   https://github.com/johannesjo/super-productivity
   See THIRD_PARTY_NOTICES.md. */
import { dateStrToUtcDate, getDateTimeFromClockString, isValidSplitTime, getDbDateStr } from './date'
import type { ScheduleConfig, SpTaskLike } from './task'

const MIN_TASK_DURATION = 60 * 1000

type TimedTask = Pick<SpTaskLike, 'dueWithTime' | 'timeEstimate' | 'timeSpent' | 'subTasks'> & { id?: string }

export const getTimeLeftForTask = (task: Pick<SpTaskLike, 'timeEstimate' | 'timeSpent'>): number =>
  Math.max(0, task.timeEstimate - task.timeSpent)

/** The wall-clock slot a scheduled task occupies. */
export const getScheduledTaskInterval = (
  task: TimedTask,
  currentTaskId: string | null,
  now: number,
  fallbackDuration = 0,
): { start: number; end: number } => {
  const bookedStart = task.dueWithTime as number
  if (task.id === currentTaskId && bookedStart <= now) {
    const end = bookedStart + (Math.max(0, task.timeEstimate) || 0)
    return { start: Math.min(now, end), end }
  }
  const duration = Math.max(0, getTimeLeftForTask(task)) || fallbackDuration
  return { start: bookedStart, end: bookedStart + duration }
}

/** Ids of tasks whose scheduled slots overlap. */
export const getTimeConflictTaskIds = (
  tasks: (SpTaskLike & { dueWithTime: number })[],
  currentTaskId: string | null = null,
  now = Date.now(),
): Set<string> => {
  const relevantTasks = tasks
    .filter((task) => !task.isDone)
    .map((task) => ({
      id: task.id,
      ...getScheduledTaskInterval(task, currentTaskId, now, MIN_TASK_DURATION),
    }))
    .filter(({ start, end }) => start < end)
    .sort((a, b) => a.start - b.start)

  const conflictingIds = new Set<string>()
  let latestEndingTask: (typeof relevantTasks)[number] | undefined

  for (const task of relevantTasks) {
    if (latestEndingTask && task.start < latestEndingTask.end) {
      conflictingIds.add(latestEndingTask.id)
      conflictingIds.add(task.id)
    }
    if (!latestEndingTask || task.end > latestEndingTask.end) latestEndingTask = task
  }
  return conflictingIds
}

/** Does a scheduled task run outside the configured work hours? */
export const isTaskOutsideWorkHours = (
  task: Pick<SpTaskLike, 'dueWithTime' | 'timeEstimate' | 'timeSpent' | 'subTasks'> & { id?: string },
  scheduleConfig?: ScheduleConfig | null,
  currentTaskId: string | null = null,
  now = Date.now(),
): boolean => {
  if (
    !scheduleConfig?.isWorkStartEndEnabled ||
    typeof task.dueWithTime !== 'number' ||
    !isValidSplitTime(scheduleConfig.workStart) ||
    !isValidSplitTime(scheduleConfig.workEnd)
  ) {
    return false
  }
  const dayDate = dateStrToUtcDate(getDbDateStr(task.dueWithTime))
  const workStart = getDateTimeFromClockString(scheduleConfig.workStart, dayDate)
  const workEnd = getDateTimeFromClockString(scheduleConfig.workEnd, dayDate)
  const { start, end } = getScheduledTaskInterval(
    { ...task, dueWithTime: task.dueWithTime },
    currentTaskId,
    now,
    MIN_TASK_DURATION,
  )
  return start < workStart || end > workEnd
}

export const DEFAULT_WORK_HOURS = 8 * 60 * 60 * 1000

/** Free working time in a day, minus a lunch break when it sits inside work hours. */
export const calculateAvailableHours = (dayDate: string, scheduleConfig: ScheduleConfig): number => {
  if (!scheduleConfig.isWorkStartEndEnabled) return DEFAULT_WORK_HOURS
  const date = dateStrToUtcDate(dayDate)
  try {
    const workStart = getDateTimeFromClockString(scheduleConfig.workStart, date)
    const workEnd = getDateTimeFromClockString(scheduleConfig.workEnd, date)
    let availableTime = workEnd - workStart
    if (scheduleConfig.isLunchBreakEnabled && scheduleConfig.lunchBreakStart && scheduleConfig.lunchBreakEnd) {
      const lunchStart = getDateTimeFromClockString(scheduleConfig.lunchBreakStart, date)
      const lunchEnd = getDateTimeFromClockString(scheduleConfig.lunchBreakEnd, date)
      if (lunchStart >= workStart && lunchEnd <= workEnd) availableTime -= lunchEnd - lunchStart
    }
    return Math.max(0, availableTime)
  } catch {
    return DEFAULT_WORK_HOURS
  }
}

/** `count` day strings starting at `start`, keeping only `includedWeekDays` (0 = Sunday). */
export const buildDayWindow = (
  start: Date,
  count: number,
  includedWeekDays: readonly number[],
  toDayStr: (d: Date) => string,
): string[] => {
  if (includedWeekDays.length === 0) return []
  const cursor = new Date(start)
  cursor.setHours(12, 0, 0, 0)
  const daysToShow: string[] = []
  let daysAdded = 0
  while (daysAdded < count) {
    if (includedWeekDays.includes(cursor.getDay())) {
      daysToShow.push(toDayStr(cursor))
      daysAdded++
    }
    cursor.setDate(cursor.getDate() + 1)
  }
  return daysToShow
}

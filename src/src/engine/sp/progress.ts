/* Ported from Super Productivity (MIT) — get-sub-task-progress.ts,
   sum-sub-task-time-left.ts, calc-total-time-spent.ts
   https://github.com/johannesjo/super-productivity
   See THIRD_PARTY_NOTICES.md. */
import type { ChecklistProgress, SpTaskLike, TimeSpentOnDay } from './task'

/** Done vs total subtasks, or null when there are none. */
export const getSubTaskProgress = (
  subTasks?: readonly Pick<SpTaskLike, 'isDone'>[] | null,
): ChecklistProgress | null => {
  if (!subTasks?.length) return null
  let done = 0
  for (const subTask of subTasks) if (subTask.isDone) done++
  return { done, total: subTasks.length }
}

/** Work still outstanding across subtasks; an overrun clamps at 0. */
export const sumSubTaskTimeLeft = (subTasks: SpTaskLike[]): number =>
  subTasks?.length
    ? subTasks.reduce(
        (acc, subTask) =>
          acc + (subTask.isDone ? 0 : Math.max(0, subTask.timeEstimate - subTask.timeSpent)),
        0,
      )
    : 0

export const calcTotalTimeSpent = (timeSpentOnDay: TimeSpentOnDay): number => {
  let totalTimeSpent = 0
  Object.keys(timeSpentOnDay).forEach((strDate) => {
    if (timeSpentOnDay[strDate]) totalTimeSpent += +timeSpentOnDay[strDate]
  })
  return totalTimeSpent
}

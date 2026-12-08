/* Shapes shared by the ported Super Productivity helpers (MIT).
   Only the fields the ported functions read are declared. */

export interface SpTaskLike {
  id: string
  isDone: boolean
  dueDay?: string
  dueWithTime?: number
  deadlineDay?: string
  deadlineWithTime?: number
  timeEstimate: number
  timeSpent: number
  subTasks?: SpTaskLike[]
  parentId?: string
}

export type TimeSpentOnDay = Record<string, number>

export interface ScheduleConfig {
  isWorkStartEndEnabled: boolean
  workStart: string
  workEnd: string
  isLunchBreakEnabled?: boolean
  lunchBreakStart?: string
  lunchBreakEnd?: string
}

export interface ChecklistProgress {
  done: number
  total: number
}

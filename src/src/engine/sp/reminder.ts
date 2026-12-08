/* Ported from Super Productivity (MIT) — remind-option-to-milliseconds.ts
   https://github.com/johannesjo/super-productivity
   See THIRD_PARTY_NOTICES.md. */

const DAY_MS = 24 * 60 * 60 * 1000
const THREE_DAYS_MS = 3 * DAY_MS
const WEEK_MS = 7 * DAY_MS

export type ReminderOption = 'atStart' | 'm5' | 'm10' | 'm15' | 'm30' | 'h1' | 'd1' | 'd3' | 'w1' | 'doNotRemind'

export const remindOptionToMilliseconds = (due: number, remindOptId: ReminderOption): number | undefined => {
  switch (remindOptId) {
    case 'atStart': return due
    case 'm5': return due - 5 * 60 * 1000
    case 'm10': return due - 10 * 60 * 1000
    case 'm15': return due - 15 * 60 * 1000
    case 'm30': return due - 30 * 60 * 1000
    case 'h1': return due - 60 * 60 * 1000
    case 'd1': return due - DAY_MS
    case 'd3': return due - THREE_DAYS_MS
    case 'w1': return due - WEEK_MS
  }
  return undefined
}

export const millisecondsDiffToRemindOption = (due: number, remindAt?: number): ReminderOption => {
  if (typeof remindAt !== 'number') return 'doNotRemind'
  const diff = due - remindAt
  const diffInMinutes = diff / (60 * 1000)
  const diffInDays = diff / DAY_MS
  if (diffInDays >= 5) return 'w1'
  if (diffInDays >= 2) return 'd3'
  if (diffInDays >= 0.5) return 'd1'
  if (diffInMinutes >= 45) return 'h1'
  if (diffInMinutes >= 22.5) return 'm30'
  if (diffInMinutes >= 12.5) return 'm15'
  if (diffInMinutes >= 7.5) return 'm10'
  if (diffInMinutes >= 2.5) return 'm5'
  return 'atStart'
}

import type { CalEvent, Habit, Settings, Task } from './core'
import { reminderAtFor } from './engine'

export interface NativeBridge {
  scheduleReminder: (id: string, title: string, body: string, atMs: number, route: string) => void
  cancelAll: () => void
  copyText: (text: string) => void
  share: (text: string) => void
  /** writes a file into Downloads; returns where it went, or '' when it failed. Older builds do not have it. */
  saveFile?: (name: string, mime: string, base64: string) => string
  toast: (msg: string) => void
  vibrate: (ms: number) => void
}

declare global {
  interface Window {
    FreeWayNative?: NativeBridge
    __fwOpen?: (route: string) => void
    __fwBack?: () => boolean
  }
}

export const native = (): NativeBridge | undefined => (typeof window === 'undefined' ? undefined : window.FreeWayNative)

export function shareText(text: string) {
  const n = native()
  if (n) return n.share(text)
  if (navigator.share) return navigator.share({ text }).catch(() => {})
  if (navigator.clipboard) return navigator.clipboard.writeText(text).catch(() => {})
}

export function copyText(text: string) {
  const n = native()
  if (n) return n.copyText(text)
  if (navigator.clipboard) return navigator.clipboard.writeText(text).catch(() => {})
}

const DAY = 86400000

/** Mirrors the app's reminders into Android alarms so they fire with the app closed. */
export function syncNativeReminders(opts: { tasks: Task[]; events: CalEvent[]; habits: Habit[]; settings: Settings }) {
  const n = native()
  if (!n) return
  n.cancelAll()
  if (!opts.settings.notifications) return
  const now = Date.now()
  const horizon = now + 30 * DAY
  const add = (id: string, title: string, body: string, at: number, route: string) => {
    if (at > now + 15000 && at < horizon) n.scheduleReminder(id, title, body, at, route)
  }

  if (opts.settings.notifTasks) {
    for (const t of opts.tasks) {
      if (t.status === 'done' || t.status === 'archived') continue
      const at = t.reminderAt
        ? new Date(t.reminderAt).getTime()
        : reminderAtFor(t.dueAt, opts.settings.reminderLead ?? 'm10')
      if (typeof at === 'number' && !isNaN(at)) add('task-' + t.id, t.title, 'ميعاد المهمة دلوقتي', at, 'task:' + t.id)
    }
  }

  if (opts.settings.notifEvents) {
    for (const e of opts.events) {
      const at = new Date(e.startAt).getTime() - 10 * 60000
      if (!isNaN(at)) add('event-' + e.id, e.title, 'بعد ١٠ دقايق', at, 'event:' + e.id)
    }
  }

  if (opts.settings.notifHabits) {
    const [h, m] = (opts.settings.workStart || '09:00').split(':').map(Number)
    for (const habit of opts.habits) {
      if (habit.archived) continue
      for (let d = 0; d < 7; d++) {
        const at = new Date()
        at.setDate(at.getDate() + d)
        at.setHours(h || 9, m || 0, 0, 0)
        add('habit-' + habit.id + '-' + d, habit.name, 'افتكر عادتك النهاردة', at.getTime(), 'habit:' + habit.id)
      }
    }
  }
}

import { sameDay, ymd, type Task } from './core'

// keeps the home screen widget in step with the app: one short line, no
// private detail. On the web the bridge is missing and this does nothing.
export function syncWidget(tasks: Task[], lang: 'ar' | 'en') {
  const bridge = (window as any).FreeWayNative
  if (!bridge?.setWidgetSummary) return
  const open = tasks.filter(t => t.status !== 'done' && t.status !== 'archived')
  const today = ymd(new Date())
  const dueToday = open.filter(t => t.dueAt && sameDay(t.dueAt, today))
  let line = ''
  if (open.length) {
    line = lang === 'ar'
      ? `${open.length} مهمة مفتوحة${dueToday.length ? ` · ${dueToday.length} النهاردة` : ''}`
      : `${open.length} open${dueToday.length ? ` · ${dueToday.length} due today` : ''}`
  }
  try { bridge.setWidgetSummary(line) } catch { }
}

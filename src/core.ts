import Dexie, { type Table } from 'dexie'
import type { ReminderOption } from './engine/sp/reminder'

/* ============================== TYPES ============================== */
export type Lang = 'ar' | 'en'
export type Theme = 'light' | 'dark' | 'sand' | 'sage' | 'ocean' | 'rose' | 'graphite' | 'midnight'
export type Status = 'inbox' | 'todo' | 'doing' | 'waiting' | 'done' | 'archived'
export type Priority = 'critical' | 'high' | 'medium' | 'low'
export type ViewType = 'table' | 'board' | 'list' | 'calendar'

export interface Subtask { id: string; title: string; done: boolean }
export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'custom'
  interval: number
  weekdays?: number[]
  until?: string
}

export interface Task {
  id: string
  title: string
  description: string
  status: Status
  priority: Priority
  projectId?: string
  tags: string[]
  startAt?: string
  dueAt?: string
  estimateMin?: number
  actualMin?: number
  subtasks: Subtask[]
  blockedBy: string[]
  recurrence?: Recurrence
  reminderAt?: string
  pinned?: boolean
  goalId?: string
  createdAt: string
  updatedAt: string
  completedAt?: string
  order: number
  postponeCount: number
}

export interface Project {
  id: string
  name: string
  emoji: string
  color: string
  description: string
  columns: { id: string; title: string; status: Status }[]
  archived: boolean
  createdAt: string
}

export interface Block { id: string; type: 'h1' | 'h2' | 'text' | 'todo' | 'bullet' | 'quote' | 'code' | 'divider' | 'view'; text: string; done?: boolean; viewId?: string }
export interface Page {
  id: string
  title: string
  icon: string
  parentId?: string
  projectId?: string
  blocks: Block[]
  tags: string[]
  journalDate?: string
  createdAt: string
  updatedAt: string
}

export interface SavedView {
  id: string
  name: string
  type: ViewType
  filters: { status?: Status[]; priority?: Priority[]; projectId?: string; tag?: string; search?: string }
  sort: 'priority' | 'due' | 'created' | 'title'
  groupBy: 'none' | 'status' | 'priority' | 'project'
}

export interface Habit {
  id: string
  name: string
  icon: string
  targetPerWeek: number
  archived: boolean
  createdAt: string
}
export interface HabitLog { id: string; habitId: string; date: string }

export interface Goal {
  id: string
  title: string
  description: string
  dueAt?: string
  taskIds: string[]
  milestones: { id: string; title: string; done: boolean }[]
  createdAt: string
}

export interface FocusSession {
  id: string
  taskId?: string
  startedAt: string
  endedAt: string
  minutes: number
  mode: 'focus' | 'break'
}

export interface CalEvent {
  id: string
  title: string
  startAt: string
  endAt: string
  locked: boolean
  color?: string
  taskId?: string
}

export interface Settings {
  id: 'app'
  lang: Lang
  theme: Theme
  offerSeen: boolean
  /** how many times the full-screen offer was skipped; after two it stops asking */
  offerSkips: number
  /** true once a spot was claimed, so the offer stops appearing */
  offerClaimed: boolean
  accent: string
  weekStart: 0 | 6
  workStart: string
  workEnd: string
  reminderLead?: ReminderOption
  notifications: boolean
  notifTasks: boolean
  notifEvents: boolean
  notifFocus: boolean
  notifHabits: boolean
  autoPlan: boolean
  weights: { urgency: number; importance: number; time: number; goal: number; context: number }
  widgets: { id: string; hidden: boolean }[]
  focusPreset: '25/5' | '50/10' | 'custom'
  focusMinutes: number
  breakMinutes: number
  dailyFocusTarget: number
  pin?: string
}

/* ============================== DB ============================== */
class FreeWayDB extends Dexie {
  tasks!: Table<Task, string>
  projects!: Table<Project, string>
  pages!: Table<Page, string>
  views!: Table<SavedView, string>
  habits!: Table<Habit, string>
  habitLogs!: Table<HabitLog, string>
  goals!: Table<Goal, string>
  sessions!: Table<FocusSession, string>
  events!: Table<CalEvent, string>
  settings!: Table<Settings, string>
  constructor() {
    super('freeway')
    this.version(1).stores({
      tasks: 'id, status, priority, projectId, dueAt, createdAt',
      projects: 'id, createdAt',
      pages: 'id, parentId, projectId, journalDate, updatedAt',
      views: 'id',
      habits: 'id',
      habitLogs: 'id, habitId, date',
      goals: 'id',
      sessions: 'id, startedAt',
      events: 'id, startAt',
      settings: 'id'
    })
  }
}
export const db = new FreeWayDB()

/* ============================== HELPERS ============================== */
/** ids are server-side uuid columns, so every record gets a real uuid */
export const uid = () => {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  // fallback for old engines: v4 shaped from getRandomValues
  const b = new Uint8Array(16)
  if (c && c.getRandomValues) c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
export const nowISO = () => new Date().toISOString()
export const pad = (n: number) => String(n).padStart(2, '0')
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => ymd(new Date())
export const fromYmd = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const sameDay = (a: string, b: string) => a.slice(0, 10) === b.slice(0, 10)
export const clamp = (n: number, a = 0, b = 100) => Math.max(a, Math.min(b, n))

export const STATUSES: Status[] = ['inbox', 'todo', 'doing', 'waiting', 'done', 'archived']
export const PRIORITIES: Priority[] = ['critical', 'high', 'medium', 'low']

export const defaultSettings: Settings = {
  id: 'app',
  lang: 'ar',
  theme: 'light',
  offerSeen: false,
  offerSkips: 0,
  offerClaimed: false,
  accent: '#F2603C',
  weekStart: 6,
  workStart: '09:00',
  workEnd: '17:00',
  reminderLead: 'm10',
  notifications: true,
  notifTasks: true,
  notifEvents: true,
  notifFocus: true,
  notifHabits: true,
  autoPlan: true,
  weights: { urgency: 30, importance: 25, time: 20, goal: 15, context: 10 },
  widgets: [
    { id: 'progress', hidden: false },
    { id: 'plan', hidden: false },
    { id: 'overdue', hidden: false },
    { id: 'agenda', hidden: false },
    { id: 'projects', hidden: false },
    { id: 'habits', hidden: false },
    { id: 'focus', hidden: false },
    { id: 'week', hidden: false }
  ],
  focusPreset: '25/5',
  focusMinutes: 25,
  breakMinutes: 5,
  dailyFocusTarget: 120
}

/* ============================== SEED ============================== */
export async function ensureSeed() {
  const s = await db.settings.get('app')
  if (!s) await db.settings.put(defaultSettings)
  const count = await db.tasks.count()
  if (count > 0) return
  const t = new Date()
  const mk = (over: Partial<Task>): Task => ({
    id: uid(), title: '', description: '', status: 'todo', priority: 'medium', tags: [],
    subtasks: [], blockedBy: [], createdAt: nowISO(), updatedAt: nowISO(), order: Date.now(), postponeCount: 0, ...over
  })
  const p1: Project = { id: uid(), name: 'شغل', emoji: 'briefcase', color: '#F2603C', description: '', archived: false, createdAt: nowISO(), columns: [
    { id: 'todo', title: 'للعمل', status: 'todo' }, { id: 'doing', title: 'شغّال عليه', status: 'doing' }, { id: 'done', title: 'خلص', status: 'done' }] }
  const p2: Project = { id: uid(), name: 'شخصي', emoji: 'leaf', color: '#7C6CF0', description: '', archived: false, createdAt: nowISO(), columns: [
    { id: 'todo', title: 'للعمل', status: 'todo' }, { id: 'doing', title: 'شغّال عليه', status: 'doing' }, { id: 'done', title: 'خلص', status: 'done' }] }
  await db.projects.bulkPut([p1, p2])
  const d = new Date(t.getFullYear(), t.getMonth(), t.getDate(), 10, 30)
  await db.tasks.bulkPut([
    mk({ title: 'جهّز عرض العميل', priority: 'critical', projectId: p1.id, dueAt: new Date(t.getFullYear(), t.getMonth(), t.getDate(), 14, 0).toISOString(), estimateMin: 45, tags: ['عرض'] }),
    mk({ title: 'راجع إيميلات الصبح', priority: 'high', projectId: p1.id, dueAt: d.toISOString(), estimateMin: 15, tags: ['إيميل'] }),
    mk({ title: 'اتمرن ٣٠ دقيقة', priority: 'medium', projectId: p2.id, dueAt: new Date(t.getFullYear(), t.getMonth(), t.getDate(), 14, 20).toISOString(), estimateMin: 30, tags: ['صحة'] }),
    mk({ title: 'اقرأ ٢٠ صفحة', priority: 'low', projectId: p2.id, estimateMin: 25, tags: ['قراءة'] }),
    mk({ title: 'اكتب أول صفحة في FREE WAY', status: 'inbox', priority: 'medium', estimateMin: 10, tags: ['تجربة'] })
  ])
  const h: Habit[] = [
    { id: uid(), name: 'قراءة', icon: 'book', targetPerWeek: 5, archived: false, createdAt: nowISO() },
    { id: uid(), name: 'رياضة', icon: 'run', targetPerWeek: 4, archived: false, createdAt: nowISO() },
    { id: uid(), name: 'ماء ٨ أكواب', icon: 'water', targetPerWeek: 7, archived: false, createdAt: nowISO() }
  ]
  await db.habits.bulkPut(h)
  await db.pages.put({
    id: uid(), title: 'أهلاً بيك في FREE WAY', icon: 'wave', blocks: [
      { id: uid(), type: 'h1', text: 'FREE WAY' },
      { id: uid(), type: 'text', text: 'مساحة واحدة للمهام والملاحظات والوقت. كل حاجة هنا بتتحفظ على جهازك وبتشتغل من غير إنترنت.' },
      { id: uid(), type: 'h2', text: 'ابدأ من هنا' },
      { id: uid(), type: 'bullet', text: 'من «النهاردة» هتلاقي أهم ٣ حاجات المفروض تعملها.' },
      { id: uid(), type: 'bullet', text: 'من «المهام» ضيف أي حاجة وحدد لها وقت وميعاد.' },
      { id: uid(), type: 'bullet', text: 'من «المعرفة» اكتب ملاحظاتك واربطها بالمشاريع.' }
    ], tags: [], createdAt: nowISO(), updatedAt: nowISO()
  })
  await db.views.put({ id: uid(), name: 'كل المهام', type: 'table', filters: {}, sort: 'priority', groupBy: 'status' })
}

/* ============================== PRIORITY ENGINE ============================== */
export interface ScorePart { key: 'urgency' | 'importance' | 'time' | 'goal' | 'context'; value: number }
export interface Scored { task: Task; score: number; parts: ScorePart[]; why: string[] }

const PRIORITY_VALUE: Record<Priority, number> = { critical: 100, high: 75, medium: 50, low: 25 }

export function scoreTask(task: Task, opts: { now?: Date; freeMinutesToday?: number; weights?: Settings['weights'] } = {}): Scored {
  const now = opts.now ?? new Date()
  const w = opts.weights ?? defaultSettings.weights
  const parts: ScorePart[] = []
  const why: string[] = []

  // Deadline urgency
  let urgency = 0
  if (task.dueAt) {
    const due = new Date(task.dueAt)
    const hours = (due.getTime() - now.getTime()) / 3600000
    if (hours < 0) {
      urgency = 100
      const late = Math.abs(hours)
      why.push(late > 48 ? `متأخرة ${Math.floor(late / 24)} يوم` : `متأخرة ${Math.max(1, Math.round(late))} ساعة`)
    } else if (hours <= 24) { urgency = 90 - (hours / 24) * 20; why.push('ميعادها خلال ٢٤ ساعة') }
    else if (hours <= 72) { urgency = 70 - ((hours - 24) / 48) * 20 }
    else if (hours <= 168) { urgency = 50 - ((hours - 72) / 96) * 20 }
    else urgency = Math.max(5, 30 - ((hours - 168) / 168) * 20)
  } else { urgency = 25 }
  parts.push({ key: 'urgency', value: clamp(urgency) })

  // Importance
  let importance = PRIORITY_VALUE[task.priority]
  if (task.pinned) { importance = clamp(importance + 10); why.push('مثبتها بنفسك') }
  if (task.priority === 'critical') why.push('أولوية حرجة')
  else if (task.priority === 'high') why.push('أولوية عالية')
  parts.push({ key: 'importance', value: clamp(importance) })

  // Time sensitivity: fits the free time you actually have
  const free = opts.freeMinutesToday ?? 240
  const est = task.estimateMin ?? 30
  let time = 50
  if (est <= free) time = 60 + Math.min(30, (free - est) / Math.max(1, free) * 30)
  else time = 20
  if (est <= 15) { time = clamp(time + 10); why.push('مهمة قصيرة تقدر تخلصها في وقت صغير') }
  else if (est > free) why.push('محتاجة وقت أطول من الفاضي عندك النهاردة')
  parts.push({ key: 'time', value: clamp(time) })

  // Goal alignment
  let goal = 20
  if (task.goalId) { goal = 85; why.push('مرتبطة بهدف') }
  else if (task.projectId) goal = 55
  parts.push({ key: 'goal', value: clamp(goal) })

  // Context compatibility (working hours / due window)
  let context = 50
  if (task.dueAt) {
    const h = new Date(task.dueAt).getHours()
    if (h >= 9 && h <= 18) context = 80
  } else context = 45
  if (task.blockedBy.length > 0) { context = 0; why.push('متوقفة على مهمة تانية') }
  parts.push({ key: 'context', value: clamp(context) })

  const total = w.urgency * (parts[0].value / 100) + w.importance * (parts[1].value / 100) +
    w.time * (parts[2].value / 100) + w.goal * (parts[3].value / 100) + w.context * (parts[4].value / 100)
  const sum = w.urgency + w.importance + w.time + w.goal + w.context || 1
  const score = Math.round((total / sum) * 100)
  return { task, score, parts, why }
}

export function recommend(tasks: Task[], opts: { limit?: number; now?: Date; freeMinutesToday?: number; weights?: Settings['weights'] } = {}): Scored[] {
  const now = opts.now ?? new Date()
  const blocked = new Set<string>()
  tasks.forEach(t => t.blockedBy.forEach(b => blocked.add(b)))
  const open = tasks.filter(t => t.status !== 'done' && t.status !== 'archived')
  const scored = open.map(t => scoreTask(t, { now, freeMinutesToday: opts.freeMinutesToday, weights: opts.weights }))
    .filter(s => {
      if (s.task.blockedBy.length > 0) return false
      return true
    })
    .sort((a, b) => b.score - a.score)
  // avoid overloading: cap total estimated minutes to the free time
  const free = opts.freeMinutesToday ?? 240
  const out: Scored[] = []
  let used = 0
  for (const s of scored) {
    const est = s.task.estimateMin ?? 30
    if (out.length < 3 && used + est <= Math.max(free, 60)) { out.push(s); used += est }
    if (out.length >= (opts.limit ?? 3)) break
  }
  return out.length ? out : scored.slice(0, opts.limit ?? 3)
}

/* ============================== RECURRENCE ============================== */
export function nextOccurrence(from: Date, rule: Recurrence): Date {
  const d = new Date(from)
  const n = Math.max(1, rule.interval || 1)
  if (rule.freq === 'daily') d.setDate(d.getDate() + n)
  else if (rule.freq === 'weekly') {
    const days = rule.weekdays?.length ? rule.weekdays.slice().sort((a, b) => a - b) : [from.getDay()]
    let cur = new Date(from)
    for (let i = 1; i <= 14 * n; i++) {
      cur = addDays(from, i)
      if (days.includes(cur.getDay())) { d.setTime(cur.getTime()); break }
    }
  } else if (rule.freq === 'monthly') d.setMonth(d.getMonth() + n)
  else d.setDate(d.getDate() + n)
  return d
}
export function isRecurrenceDue(task: Task, now = new Date()) {
  if (!task.recurrence || !task.dueAt) return false
  if (task.recurrence.until && new Date(task.recurrence.until) < now) return false
  return new Date(task.dueAt) < now
}

/* ============================== SMART SCHEDULER ============================== */
export interface PlanBlock { taskId: string; start: Date; end: Date; reason: string }
export function buildDayPlan(tasks: Task[], events: CalEvent[], settings: Settings, now = new Date()): PlanBlock[] {
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(settings.workStart.split(':')[0]), Number(settings.workStart.split(':')[1]))
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(settings.workEnd.split(':')[0]), Number(settings.workEnd.split(':')[1]))
  const busy = events.filter(e => sameDay(e.startAt, now.toISOString()))
    .map(e => ({ s: new Date(e.startAt).getTime(), e: new Date(e.endAt).getTime() }))
    .sort((a, b) => a.s - b.s)
  const free: { s: number; e: number }[] = []
  let cursor = Math.max(dayStart.getTime(), now.getTime())
  for (const b of busy) {
    if (b.s > cursor) free.push({ s: cursor, e: Math.min(b.s, dayEnd.getTime()) })
    cursor = Math.max(cursor, b.e)
  }
  if (cursor < dayEnd.getTime()) free.push({ s: cursor, e: dayEnd.getTime() })
  const freeMinutes = free.reduce((acc, f) => acc + Math.max(0, (f.e - f.s) / 60000), 0)
  const ranked = recommend(tasks, { now, freeMinutesToday: freeMinutes })
  const blocks: PlanBlock[] = []
  let fi = 0
  for (const s of ranked) {
    const est = (s.task.estimateMin ?? 30) * 60000
    while (fi < free.length && free[fi].e - free[fi].s < Math.min(est, 15 * 60000)) fi++
    if (fi >= free.length) break
    const slot = free[fi]
    const start = slot.s
    const end = Math.min(slot.e, start + est)
    blocks.push({ taskId: s.task.id, start: new Date(start), end: new Date(end), reason: s.why.join(' · ') || 'أعلى تقييم' })
    slot.s = end
    if (slot.e - slot.s < 10 * 60000) fi++
  }
  return blocks
}

export function findConflicts(events: CalEvent[], tasks: Task[]) {
  const all = [
    ...events.map(e => ({ id: e.id, title: e.title, s: new Date(e.startAt).getTime(), e: new Date(e.endAt).getTime() })),
    ...tasks.filter(t => t.startAt && t.dueAt).map(t => ({ id: t.id, title: t.title, s: new Date(t.startAt!).getTime(), e: new Date(t.dueAt!).getTime() }))
  ].sort((a, b) => a.s - b.s)
  const out: { a: string; b: string }[] = []
  for (let i = 1; i < all.length; i++) if (all[i].s < all[i - 1].e) out.push({ a: all[i - 1].title, b: all[i].title })
  return out
}

/* ============================== ANALYTICS ============================== */
export interface DayStat { date: string; done: number; focus: number }
export function analytics(tasks: Task[], sessions: FocusSession[], habits: Habit[], logs: HabitLog[], days = 30) {
  const start = addDays(startOfDay(new Date()), -days + 1)
  const byDay: DayStat[] = []
  for (let i = 0; i < days; i++) {
    const d = addDays(start, i)
    const key = ymd(d)
    byDay.push({
      date: key,
      done: tasks.filter(t => t.completedAt && sameDay(t.completedAt, key)).length,
      focus: Math.round(sessions.filter(s => s.mode === 'focus' && sameDay(s.startedAt, key)).reduce((a, s) => a + s.minutes, 0))
    })
  }
  const doneTotal = byDay.reduce((a, d) => a + d.done, 0)
  const focusTotal = byDay.reduce((a, d) => a + d.focus, 0)
  const overdue = tasks.filter(t => t.status !== 'done' && t.status !== 'archived' && t.dueAt && new Date(t.dueAt) < new Date()).length
  const postponed = tasks.reduce((a, t) => a + (t.postponeCount || 0), 0)
  const estimate = tasks.filter(t => t.status === 'done').reduce((a, t) => a + (t.estimateMin || 0), 0)
  const actual = tasks.filter(t => t.status === 'done').reduce((a, t) => a + (t.actualMin || 0), 0)
  const habitRate = habits.length ? Math.round(habits.reduce((acc, h) => {
    const done = logs.filter(l => l.habitId === h.id && new Date(l.date) >= start).length
    const target = (h.targetPerWeek / 7) * days
    return acc + Math.min(1, done / Math.max(1, target))
  }, 0) / habits.length * 100) : 0
  return { byDay, doneTotal, focusTotal, overdue, postponed, estimate, actual, habitRate, enough: doneTotal + focusTotal > 0 }
}

/* ============================== QUICK CAPTURE PARSER ============================== */
export function parseQuick(text: string, lang: Lang): Partial<Task> {
  let t = text.trim()
  const out: Partial<Task> = { tags: [] }
  const tagRe = /#([^\s#]+)/g
  let m: RegExpExecArray | null
  while ((m = tagRe.exec(t))) { out.tags!.push(m[1]); t = t.replace(m[0], '') }
  if (/!1\b|!critical/.test(t)) { out.priority = 'critical'; t = t.replace(/!1\b|!critical/g, '') }
  else if (/!2\b|!high/.test(t)) { out.priority = 'high'; t = t.replace(/!2\b|!high/g, '') }
  else if (/!3\b|!medium/.test(t)) { out.priority = 'medium'; t = t.replace(/!3\b|!medium/g, '') }
  else if (/!4\b|!low/.test(t)) { out.priority = 'low'; t = t.replace(/!4\b|!low/g, '') }
  const est = t.match(/(\d+)\s*(د|دقيقة|m|min)\b/) || t.match(/(\d+)\s*(س|ساعة|h|hour)\b/)
  if (est) {
    out.estimateMin = est[2].match(/[سh]/) ? Number(est[1]) * 60 : Number(est[1])
    t = t.replace(est[0], '')
  }
  const time = t.match(/(\d{1,2}):(\d{2})/)
  const tomorrow = /بكرة|غدا|غداً|tomorrow/i.test(t)
  const todayWord = /النهاردة|اليوم|today/i.test(t)
  if (tomorrow || todayWord || time) {
    const d = new Date()
    if (tomorrow) d.setDate(d.getDate() + 1)
    if (time) { d.setHours(Number(time[1]), Number(time[2]), 0, 0); t = t.replace(time[0], '') }
    else d.setHours(9, 0, 0, 0)
    out.dueAt = d.toISOString()
    t = t.replace(/بكرة|غدا|غداً|tomorrow|النهاردة|اليوم|today/gi, '')
  }
  out.title = t.replace(/\s+/g, ' ').trim() || (lang === 'ar' ? 'مهمة جديدة' : 'New task')
  return out
}

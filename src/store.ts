import { create } from 'zustand'
import {
  db, defaultSettings, uid, nowISO, ymd, today, fromYmd,
  type Task, type Project, type Page, type SavedView, type Habit, type HabitLog,
  type Goal, type FocusSession, type CalEvent, type Settings, type Status, type Block
} from './core'
import { pushTask, pushNote, pushEvent, pushHabit, pushHabitLog, pushSettings, pushDelete, startSync, pullAll, purgeAttachmentsFor } from './sync'
import { parseBackup } from './data/backup'
import { restoreBackup } from './data/backupRestore'
import { eraseAllData } from './data/wipe'

export interface Toast { id: string; text: string; undo?: () => void }

interface AppState {
  loaded: boolean
  tasks: Task[]
  projects: Project[]
  pages: Page[]
  views: SavedView[]
  habits: Habit[]
  habitLogs: HabitLog[]
  goals: Goal[]
  sessions: FocusSession[]
  events: CalEvent[]
  settings: Settings
  toasts: Toast[]
  load: () => Promise<void>
  notify: (text: string, undo?: () => void) => void
  dismiss: (id: string) => void
  saveSettings: (patch: Partial<Settings>) => Promise<void>
  saveTask: (task: Task) => Promise<void>
  createTask: (patch: Partial<Task>) => Promise<Task>
  removeTask: (id: string) => Promise<void>
  toggleDone: (id: string) => Promise<void>
  duplicateTask: (id: string) => Promise<void>
  postponeTask: (id: string) => Promise<void>
  bulkUpdate: (ids: string[], patch: Partial<Task>) => Promise<void>
  saveProject: (p: Project) => Promise<void>
  savePage: (p: Page) => Promise<void>
  removePage: (id: string) => Promise<void>
  saveHabit: (h: Habit) => Promise<void>
  toggleHabit: (habitId: string, date?: string) => Promise<void>
  saveGoal: (g: Goal) => Promise<void>
  saveEvent: (e: CalEvent) => Promise<void>
  removeEvent: (id: string) => Promise<void>
  addSession: (s: FocusSession) => Promise<void>
  importData: (data: Record<string, unknown>) => Promise<void>
  resetAll: () => Promise<void>
}

const emptySettings = { ...defaultSettings }

export const useApp = create<AppState>((set, get) => ({
  loaded: false,
  tasks: [], projects: [], pages: [], views: [], habits: [], habitLogs: [], goals: [], sessions: [], events: [],
  settings: emptySettings,
  toasts: [],

  load: async () => {
    // a shipped install starts empty: settings row and nothing else
    if (!(await db.settings.get('app'))) await db.settings.put(defaultSettings)
    const [tasks, projects, pages, views, habits, habitLogs, goals, sessions, events, settings] = await Promise.all([
      db.tasks.toArray(), db.projects.toArray(), db.pages.toArray(), db.views.toArray(),
      db.habits.toArray(), db.habitLogs.toArray(), db.goals.toArray(), db.sessions.toArray(),
      db.events.toArray(), db.settings.get('app')
    ])
    // the app ships in Arabic only until the English strings are finished
    const st = { ...(settings ?? emptySettings) }
    if (st.lang !== 'ar') { st.lang = 'ar'; await db.settings.put(st) }
    set({
      loaded: true, tasks, projects, pages, views, habits, habitLogs, goals, sessions, events,
      settings: st
    })
    // anything queued while the app was closed goes out now
    startSync()
  },

  notify: (text, undo) => {
    const id = uid()
    set(s => ({ toasts: [...s.toasts, { id, text, undo }] }))
    setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), undo ? 6000 : 2600)
  },
  dismiss: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),

  saveSettings: async patch => {
    const settings = { ...get().settings, ...patch }
    set({ settings })
    await db.settings.put(settings)
    pushSettings(settings)
  },

  saveTask: async task => {
    const updated = { ...task, updatedAt: nowISO() }
    set(s => ({ tasks: s.tasks.map(t => (t.id === task.id ? updated : t)) }))
    await db.tasks.put(updated)
    pushTask(updated)
  },

  createTask: async patch => {
    const task: Task = {
      id: uid(), title: 'مهمة', description: '', status: 'todo', priority: 'medium', tags: [],
      subtasks: [], blockedBy: [], createdAt: nowISO(), updatedAt: nowISO(),
      order: Date.now(), postponeCount: 0, ...patch
    }
    set(s => ({ tasks: [task, ...s.tasks] }))
    await db.tasks.put(task)
    pushTask(task)
    return task
  },

  removeTask: async id => {
    const task = get().tasks.find(t => t.id === id)
    set(s => ({ tasks: s.tasks.filter(t => t.id !== id) }))
    await db.tasks.delete(id)
    pushDelete('tasks', id)
    // files go with the task, but only once the undo window has passed
    setTimeout(() => { if (!get().tasks.some(t => t.id === id)) void purgeAttachmentsFor(id) }, 7000)
    if (task) get().notify('اتحذفت', async () => {
      set(s => ({ tasks: [task, ...s.tasks] }))
      await db.tasks.put(task)
      pushTask(task)
    })
  },

  toggleDone: async id => {
    const t = get().tasks.find(x => x.id === id)
    if (!t) return
    const done = t.status !== 'done'
    const updated: Task = {
      ...t, status: done ? 'done' : 'todo',
      completedAt: done ? nowISO() : undefined, updatedAt: nowISO()
    }
    set(s => ({ tasks: s.tasks.map(x => (x.id === id ? updated : x)) }))
    await db.tasks.put(updated)
    pushTask(updated)
    get().notify(done ? 'خلصت' : 'رجعت للمهام', async () => {
      set(s => ({ tasks: s.tasks.map(x => (x.id === id ? t : x)) }))
      await db.tasks.put(t)
      pushTask(t)
    })
  },

  duplicateTask: async id => {
    const t = get().tasks.find(x => x.id === id)
    if (!t) return
    await get().createTask({ ...t, id: uid(), title: t.title + ' (نسخة)', status: 'todo', completedAt: undefined, createdAt: nowISO() })
    get().notify('اتنسخت')
  },

  postponeTask: async id => {
    const t = get().tasks.find(x => x.id === id)
    if (!t) return
    const base = t.dueAt ? new Date(t.dueAt) : new Date()
    base.setDate(base.getDate() + 1)
    const updated = { ...t, dueAt: base.toISOString(), postponeCount: (t.postponeCount || 0) + 1, updatedAt: nowISO() }
    set(s => ({ tasks: s.tasks.map(x => (x.id === id ? updated : x)) }))
    await db.tasks.put(updated)
    pushTask(updated)
    get().notify('اتأجلت لبكرة')
  },

  bulkUpdate: async (ids, patch) => {
    const next = get().tasks.map(t => (ids.includes(t.id) ? { ...t, ...patch, updatedAt: nowISO() } : t))
    set({ tasks: next })
    await db.tasks.bulkPut(next.filter(t => ids.includes(t.id)))
  },

  saveProject: async p => {
    set(s => ({ projects: s.projects.some(x => x.id === p.id) ? s.projects.map(x => (x.id === p.id ? p : x)) : [...s.projects, p] }))
    await db.projects.put(p)
  },

  savePage: async p => {
    const page = { ...p, updatedAt: nowISO() }
    set(s => ({ pages: s.pages.some(x => x.id === page.id) ? s.pages.map(x => (x.id === page.id ? page : x)) : [page, ...s.pages] }))
    await db.pages.put(page)
    pushNote(page)
  },

  removePage: async id => {
    set(s => ({ pages: s.pages.filter(p => p.id !== id) }))
    await db.pages.delete(id)
    setTimeout(() => { if (!get().pages.some(p => p.id === id)) void purgeAttachmentsFor(id) }, 7000)
    pushDelete('notes', id)
    get().notify('اتحذفت')
  },

  saveHabit: async h => {
    set(s => ({ habits: s.habits.some(x => x.id === h.id) ? s.habits.map(x => (x.id === h.id ? h : x)) : [...s.habits, h] }))
    await db.habits.put(h)
    pushHabit(h)
  },

  toggleHabit: async (habitId, date) => {
    const day = date ?? today()
    const existing = get().habitLogs.find(l => l.habitId === habitId && l.date === day)
    if (existing) {
      set(s => ({ habitLogs: s.habitLogs.filter(l => l.id !== existing.id) }))
      await db.habitLogs.delete(existing.id)
    } else {
      const log: HabitLog = { id: uid(), habitId, date: day }
      set(s => ({ habitLogs: [...s.habitLogs, log] }))
      await db.habitLogs.put(log)
      pushHabitLog(log)
    }
  },

  saveGoal: async g => {
    set(s => ({ goals: s.goals.some(x => x.id === g.id) ? s.goals.map(x => (x.id === g.id ? g : x)) : [...s.goals, g] }))
    await db.goals.put(g)
  },

  saveEvent: async e => {
    set(s => ({ events: s.events.some(x => x.id === e.id) ? s.events.map(x => (x.id === e.id ? e : x)) : [...s.events, e] }))
    await db.events.put(e)
    pushEvent(e)
  },
  removeEvent: async id => {
    set(s => ({ events: s.events.filter(e => e.id !== id) }))
    await db.events.delete(id)
    pushDelete('calendar_events', id)
  },

  addSession: async s => {
    set(st => ({ sessions: [...st.sessions, s] }))
    await db.sessions.put(s)
  },

  importData: async data => {
    // the same validated restore the new shell uses: an unvalidated file
    // must not write rows (or a PIN) straight into the database, and a
    // table the file does not carry must not be wiped
    const parsed = parseBackup(JSON.stringify(data))
    if (!parsed.ok || !parsed.data) {
      get().notify(parsed.errors[0] ?? 'الملف مش سليم')
      return
    }
    await restoreBackup(parsed.data)
    await get().load()
    get().notify('البيانات اترجعت')
  },

  resetAll: async () => {
    // server tombstones, money, the outbox and the watermark all go;
    // clearing only the core tables left the rest to come back on pull
    await eraseAllData()
    set({
      tasks: [], projects: [], pages: [], views: [], habits: [], habitLogs: [],
      goals: [], sessions: [], events: [],
      settings: (await db.settings.get('app')) ?? emptySettings
    })
    get().notify('اتمسح كله')
  }
}))

export const newBlock = (type: Block['type'] = 'text', text = ''): Block => ({ id: uid(), type, text })
export const journalPage = (pages: Page[], date = today()) => pages.find(p => p.journalDate === date)
export const statusOf = (s: Status) => s
export const todayISO = () => fromYmd(ymd(new Date())).toISOString()

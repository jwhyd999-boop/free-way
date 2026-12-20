import { Suspense, lazy, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import type { ReactElement } from 'react'
import { Icon } from '../design/icons'
import { TAB_ICONS, TabIconDefs, type TabIconProps } from '../design/tab-icons'
import { Btn, Chip, Sheet, cn } from '../design/primitives'
import { createTask } from '../data/repo'
import { useUi } from './ui'
import { Toasts } from './toast.tsx'
const Palette = lazy(() => import('../features/search/Palette'))
const OfferScreen = lazy(() => import('../features/offer/OfferScreen').then(m => ({ default: m.OfferScreen })))
import { LockScreen, useLock } from '../features/lock/LockGate'
import { AuthGate } from '../features/auth/AuthGate'
import { useEvents, useHabits, useSettings, useTasks } from '../data/live'
import { syncNativeReminders } from '../native'
import { applyTheme } from './theme'
import { runRecurring } from '../features/money/recurring'
import './shell.css'

type Tab = { to: string; label: string; icon: (p: TabIconProps) => ReactElement }

const TABS: Tab[] = [
  { to: '/today', label: 'النهاردة', icon: TAB_ICONS.today },
  { to: '/tasks', label: 'المهام', icon: TAB_ICONS.tasks },
  { to: '/money', label: 'فلوس', icon: TAB_ICONS.money },
  { to: '/boards', label: 'البورد', icon: TAB_ICONS.boards },
  { to: '/notes', label: 'المعرفة', icon: TAB_ICONS.notes }
]

type When = 'today' | 'tomorrow' | 'none'

/** A due date is a deadline: an untimed task added for a day is due at its end. */
const dueFor = (when: When): string | undefined => {
  if (when === 'none') return undefined
  const d = new Date()
  if (when === 'tomorrow') d.setDate(d.getDate() + 1)
  // end of that day on the device's own clock: building the ISO from a local
  // date string with a trailing Z would shift it into the next day.
  d.setHours(23, 59, 0, 0)
  return d.toISOString()
}

function QuickAdd() {
  const open = useUi(s => s.quickAdd)
  const close = useUi(s => s.closeQuickAdd)
  const [title, setTitle] = useState('')
  const [when, setWhen] = useState<When>('today')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const clean = title.trim()
    if (!clean || saving) return
    setSaving(true)
    try {
      await createTask({ title: clean, dueAt: dueFor(when) })
      setTitle('')
      setWhen('today')
      close()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={close} title="مهمة جديدة">
      <input
        className="fw-input"
        value={title}
        onChange={e => setTitle(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') void save()
        }}
        placeholder="هتعمل إيه؟"
        aria-label="عنوان المهمة"
        autoFocus
      />
      <div className="fw-inline" style={{ marginTop: 'var(--fw-s3)' }}>
        {(['today', 'tomorrow', 'none'] as When[]).map(w => (
          <Chip key={w} tone={when === w ? 'gold' : 'plain'} onClick={() => setWhen(w)}>
            {w === 'today' ? 'النهاردة' : w === 'tomorrow' ? 'بكرة' : 'من غير موعد'}
          </Chip>
        ))}
      </div>
      <div className="fw-inline" style={{ marginTop: 'var(--fw-s4)' }}>
        <Btn kind="primary" onClick={() => void save()} disabled={!title.trim() || saving}>
          ضيف
        </Btn>
        <Btn kind="plain" onClick={close}>
          إلغاء
        </Btn>
      </div>
    </Sheet>
  )
}

export default function Shell() {
  const { locked, settings, unlock } = useLock()
  const tasks = useTasks()
  const events = useEvents()
  const habits = useHabits()
  const liveSettings = useSettings()

  useEffect(() => {
    // the approved design is dark; the light theme is a choice, not a default
    applyTheme(liveSettings?.themeChosen ? liveSettings.theme : 'dark')
  }, [liveSettings?.themeChosen, liveSettings?.theme])

  // recurring movements that have come due are written when the app opens and when it comes back
  useEffect(() => {
    const run = () => void runRecurring().catch(() => undefined)
    run()
    const onVisible = () => document.visibilityState === 'visible' && run()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  // Android alarms mirror the data, so they have to be rebuilt when it changes
  useEffect(() => {
    if (!liveSettings) return
    const id = window.setTimeout(() => {
      syncNativeReminders({
        tasks: tasks ?? [],
        events: events ?? [],
        habits: habits ?? [],
        settings: liveSettings
      })
    }, 800)
    return () => window.clearTimeout(id)
  }, [tasks, events, habits, liveSettings])
  const openQuickAdd = useUi(s => s.openQuickAdd)
  const openMoneySheet = useUi(s => s.openMoneySheet)
  const { pathname } = useLocation()
  const onMoney = pathname.startsWith('/money')

  // a PIN on the device gates the whole shell, not one screen
  if (locked && settings?.pin) return <LockScreen pin={settings.pin} onUnlock={unlock} />

  return (
    <AuthGate>
      <div className="fw-app">
      <div className="fw-screen">
        <Outlet />
      </div>

      <nav className="fw-shelf" aria-label="التنقل">
        {TABS.slice(0, 2).map(t => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => cn('fw-shelf__tab', isActive && 'on')}>
            {({ isActive }) => (
              <>
                <t.icon size={26} active={isActive} />
                <span>{t.label}</span>
              </>
            )}
          </NavLink>
        ))}

        <button
          type="button"
          className="fw-shelf__fab"
          onClick={onMoney ? openMoneySheet : openQuickAdd}
          aria-label={onMoney ? 'حركة جديدة' : 'إضافة سريعة'}
        >
          <Icon.plusSolid size={22} />
        </button>

        {TABS.slice(2).map(t => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => cn('fw-shelf__tab', isActive && 'on')}>
            {({ isActive }) => (
              <>
                <t.icon size={26} active={isActive} />
                <span>{t.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <QuickAdd />
      <PaletteGate />
      <OfferGate />
      <Toasts />
      <TabIconDefs />
      </div>
    </AuthGate>
  )
}


/** Search subscribes to every table, so it only mounts when opened. Ctrl-K lives here. */
function PaletteGate() {
  const open = useUi(s => s.palette)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const ui = useUi.getState()
        if (ui.palette) ui.closePalette()
        else ui.openPalette()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  if (!open) return null
  return (
    <Suspense fallback={null}>
      <Palette />
    </Suspense>
  )
}

/**
 * The launch offer opens once, on the first launch after sign-in, and is never
 * in the way again. It reports the server's count of the ten places.
 */
function OfferGate() {
  const settings = useSettings()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!settings || settings.offerSeen || settings.offerClaimed) return
    const id = window.setTimeout(() => setOpen(true), 700)
    return () => window.clearTimeout(id)
  }, [settings])

  if (!open) return null
  return (
    <Suspense fallback={null}>
      <OfferScreen open={open} onClose={() => setOpen(false)} />
    </Suspense>
  )
}

import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { FwIcon, iconName } from './icons'
import { haptic } from './SuccessCheck'
import { useApp } from './store'
import { syncWidget } from './widget'
import { useNav, type ScreenName } from './nav'
import { useT, Sheet, fmtDate } from './ui'
import { TaskEditor } from './TaskEditor'
import { recommend, today, ymd } from './core'
import { listenOnce, parseQuickAdd } from './quickAdd'
import { Dashboard } from './screens/Dashboard'
import { Today } from './screens/Today'
import { Tasks } from './screens/Tasks'
import { Boards } from './screens/Boards'
import { Money } from './screens/Money'
import { Notes } from './screens/Notes'
import { Lock } from './screens/Lock'
import { RELOCK_MS } from './lock'
import { CalendarScreen } from './screens/CalendarScreen'
import { Habits } from './screens/Habits'
import { Focus } from './screens/Focus'
import { Analytics } from './screens/Analytics'
import { SettingsScreen } from './screens/SettingsScreen'
import { More } from './screens/More'
import { Goals } from './screens/Goals'
import { AuthScreen } from './screens/Auth'
import { InviteGate } from './screens/InviteGate'
import { ProfileStep } from './screens/ProfileStep'
import { Account } from './screens/Account'
import { Themes } from './screens/Themes'
import { About as AboutScreen } from './screens/About'
import { OfferSheet } from './screens/OfferSheet'
import { Notifications } from './screens/Notifications'
import { useAuth } from './auth'
import { installSessionRestore } from './sessionVault'
import { syncNativeReminders } from './native'

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24"><path d={d} /></svg>

function QuickCapture() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { capture, setCapture } = useNav()
  const createTask = useApp(s => s.createTask)
  const notify = useApp(s => s.notify)
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const stopRef = useRef<(() => void) | null>(null)
  const parsed = useMemo(() => (text.trim() ? parseQuickAdd(text) : null), [text])

  const save = async () => {
    if (!parsed) return
    await createTask({ title: parsed.title, dueAt: parsed.dueAt, estimateMin: parsed.estimateMin, priority: 'medium' })
    notify(lang === 'ar' ? 'اتضافت للمهام' : 'Added to tasks')
    setText('')
    setCapture(false)
  }

  const voice = () => {
    if (listening) { stopRef.current?.(); setListening(false); return }
    const stop = listenOnce(
      spoken => setText(spoken),
      () => setListening(false),
      lang === 'ar' ? 'ar-EG' : 'en-US'
    )
    if (!stop) {
      notify(lang === 'ar' ? 'الميكروفون مش متاح هنا — اكتبها' : 'Voice is not available here — type it')
      return
    }
    stopRef.current = stop
    setListening(true)
  }

  const close = () => { stopRef.current?.(); setListening(false); setCapture(false) }

  if (!capture) return null
  return (
    <Sheet open onClose={close} title={t('quickAdd')}>
      <div className="cap-row">
        <input
          autoFocus value={text} onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') save() }}
          placeholder={lang === 'ar' ? 'بكرة ٣ العصر اجتماع' : 'Tomorrow 3pm meeting'}
          className="cap-input"
        />
        <button className={'cap-mic' + (listening ? ' on' : '')} onClick={voice} aria-label={lang === 'ar' ? 'إدخال بالصوت' : 'Speak'}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
            <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {listening && <p className="cap-live">{lang === 'ar' ? 'بسمعك… اتكلم' : 'Listening…'}</p>}
      {parsed && (
        <div className="cap-preview">
          <b>{parsed.title}</b>
          <div className="cap-chips">
            {parsed.dueAt && <span className="cap-chip">{fmtDate(parsed.dueAt, lang)}</span>}
            {parsed.estimateMin ? <span className="cap-chip">{parsed.estimateMin} {t('minutes')}</span> : null}
            {!parsed.dueAt && !parsed.estimateMin && <span className="cap-chip muted">{lang === 'ar' ? 'من غير ميعاد' : 'No date'}</span>}
          </div>
        </div>
      )}
      <div style={{ display: 'flex', gap: 9, marginTop: 12 }}>
        <button className="btn primary" style={{ flex: 1 }} onClick={save}>{t('save')}</button>
        <button className="btn" onClick={close}>{t('cancel')}</button>
      </div>
      <p className="muted" style={{ marginTop: 10, fontSize: 12 }}>
        {lang === 'ar' ? 'قول أو اكتب: «بكرة ٣ العصر اجتماع لمدة ٤٥ دقيقة»' : 'Say or type: "tomorrow 3pm meeting for 45 minutes"'}
      </p>
    </Sheet>
  )
}

function Palette() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { palette, setPalette, setScreen, openTask, setPageId } = useNav()
  const { tasks, pages, projects, settings } = useApp()
  const [q, setQ] = useState('')
  if (!palette) return null
  const query = q.trim().toLowerCase()
  const taskHits = query ? tasks.filter(x => x.title.toLowerCase().includes(query)).slice(0, 6) : recommend(tasks, { weights: settings.weights }).map(r => r.task).slice(0, 4)
  const pageHits = query ? pages.filter(p => p.title.toLowerCase().includes(query)).slice(0, 4) : []
  const navItems: { name: ScreenName; label: string }[] = ([
    { name: 'home', label: t('home') }, { name: 'tasks', label: t('tasks') }, { name: 'boards', label: t('boards') },
    { name: 'notes', label: t('notes') }, { name: 'calendar', label: t('calendar') }, { name: 'habits', label: t('habits') },
    { name: 'focus', label: t('focus') }, { name: 'analytics', label: t('analytics') }, { name: 'settings', label: t('settings') }
  ] as { name: ScreenName; label: string }[]).filter(n => !query || n.label.toLowerCase().includes(query))

  const go = (fn: () => void) => { fn(); setPalette(false); setQ('') }
  return (
    <div className="palette" onClick={e => { if (e.target === e.currentTarget) setPalette(false) }}>
      <div className="palette-inner">
        <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={t('search')} />
        <div className="palette-list">
          {taskHits.map(x => (
            <button key={x.id} className="palette-item" onClick={() => go(() => { openTask(x.id); setScreen('tasks') })}>
              <span><FwIcon name="checkCircle" size={16} /></span><span style={{ flex: 1 }}>{x.title}</span>
              <span className="k">{fmtDate(x.dueAt, lang)}</span>
            </button>
          ))}
          {pageHits.map(p => (
            <button key={p.id} className="palette-item" onClick={() => go(() => { setPageId(p.id); setScreen('notes') })}>
              <span><FwIcon name={iconName(p.icon || 'page')} size={16} /></span><span style={{ flex: 1 }}>{p.title}</span><span className="k">{t('notes')}</span>
            </button>
          ))}
          {navItems.map(n => (
            <button key={n.name} className="palette-item" onClick={() => go(() => setScreen(n.name))}>
              <span><FwIcon name="arrowRight" size={16} /></span><span style={{ flex: 1 }}>{n.label}</span>
            </button>
          ))}
          {!taskHits.length && !pageHits.length && !navItems.length && <div className="empty">{t('empty')}</div>}
        </div>
      </div>
    </div>
  )
}

function Toasts() {
  const { toasts, dismiss } = useApp()
  return (
    <div className="toasts">
      {toasts.map(x => (
        <div key={x.id} className="toast">
          <span>{x.text}</span>
          {x.undo && <button onClick={() => { x.undo!(); dismiss(x.id) }}>تراجع</button>}
        </div>
      ))}
    </div>
  )
}

export default function App() {
  const t = useT()
  const { loaded, load, settings, tasks, events, habits, saveSettings } = useApp()
  const { screen, setScreen, setCapture, setPalette, newTask, setNewTask, capture, palette, taskId, openTask, offerOpen, setOfferOpen } = useNav()
  const { user, ready, init, signOut, claimGate, checkClaim } = useAuth()
  const [unlocked, setUnlocked] = useState(false)
  const hiddenAt = useRef(0)
  const [online, setOnline] = useState(navigator.onLine)
  // a cold start with no local session first asks Block Store, then loads
  useEffect(() => { installSessionRestore().then(() => init()) }, [init])
  // every way in (password, Google, a restored session) asks the server the same
  // question: has this account redeemed a code? The gate opens only on a yes.
  useEffect(() => { if (user) checkClaim() }, [user, checkClaim])

  useEffect(() => { load() }, [load])
  // the launch offer is shown once, on the first open after sign-in. It used to be
  // gated on offerClaimed, which only turns true when an invite code is redeemed, so
  // anyone who never had a code got the "spot is taken" screen on every single launch.
  // offerSeen is the flag written when the screen is dismissed; it is read here now.
  const [offerFull, setOfferFull] = useState(false)
  useEffect(() => {
    if (!loaded || !user || settings.offerSeen || settings.offerClaimed) return
    const t = window.setTimeout(() => { setOfferFull(true); setOfferOpen(true) }, 700)
    return () => window.clearTimeout(t)
  }, [loaded, user, settings.offerSeen, settings.offerClaimed, setOfferOpen])
  useEffect(() => { syncWidget(tasks, settings.lang) }, [tasks, settings.lang])
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  useEffect(() => {
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.lang = settings.lang
    document.documentElement.dataset.theme = settings.theme
    // the brand orange is the action colour in every theme; on near-black
    // backgrounds a brighter tint keeps contrast without turning the app blue
    const accent = settings.theme === 'graphite' || settings.theme === 'midnight' ? '#FF7A45' : '#F2603C'
    document.documentElement.style.setProperty('--accent', accent)
  }, [settings.lang, settings.theme, settings.accent])

  useEffect(() => {
    window.__fwOpen = (route: string) => {
      const [kind, id] = route.split(':')
      if (kind === 'task' && id) { setScreen('tasks'); openTask(id) }
      else if (kind === 'event') setScreen('calendar')
      else if (kind === 'habit') setScreen('habits')
      else if (kind === 'focus') setScreen('focus')
    }
    window.__fwBack = () => {
      if (capture) { setCapture(false); return true }
      if (palette) { setPalette(false); return true }
      if (newTask) { setNewTask(false); return true }
      if (taskId) { openTask(null); return true }
      if (screen !== 'home') { setScreen('home'); return true }
      return false
    }
  }, [capture, palette, newTask, taskId, screen, setScreen, setCapture, setPalette, setNewTask, openTask])

  useEffect(() => {
    if (!user) return
    syncNativeReminders({ tasks, events, habits, settings })
  }, [tasks, events, habits, user, settings.notifications, settings.notifTasks, settings.notifEvents, settings.notifHabits, settings.workStart])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true) }
      if (e.key === 'n' && !e.ctrlKey && !e.metaKey && (e.target as HTMLElement)?.tagName === 'BODY') { setNewTask(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPalette, setNewTask])

  // reminders: check every 30s
  const notify = useApp(s => s.notify)
  useEffect(() => {
    if (!settings.notifications) return
    const id = window.setInterval(() => {
      const now = Date.now()
      tasks.forEach(x => {
        if (x.reminderAt && x.status !== 'done' && x.status !== 'archived') {
          const at = new Date(x.reminderAt).getTime()
          if (at <= now && at > now - 61000) {
            notify('⏰ ' + x.title)
            if ('Notification' in window && Notification.permission === 'granted') {
              try { new Notification('FREE WAY', { body: x.title }) } catch { /* ignore */ }
            }
          }
        }
      })
    }, 30000)
    return () => window.clearInterval(id)
  }, [tasks, settings.notifications, notify])

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now()
      else if (hiddenAt.current && Date.now() - hiddenAt.current > RELOCK_MS) { hiddenAt.current = 0; setUnlocked(false) }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest('button,[role="button"],.chip,.task,.kcard,.swatch,.palette-item,.settings-row')
      if (el) haptic(7)
    }
    document.addEventListener('pointerdown', onDown, { passive: true })
    return () => document.removeEventListener('pointerdown', onDown)
  }, [])

  if (!ready || !loaded) {
    return <div className="boot-screen"><div className="auth-logo">FW</div><span>FREE WAY</span></div>
  }

  if (!user) return <AuthScreen />
  if (claimGate === 'needed') return <InviteGate />
  if (!user.profile.onboarded) return <ProfileStep />

  // the lock sits in front of everything except sign-in and onboarding
  if (settings.pin && !unlocked) {
    return <Lock onUnlock={() => setUnlocked(true)} onForgot={() => { setUnlocked(false); signOut() }} />
  }

  const screens: Record<string, ReactElement> = {
    home: <Today />, tasks: <Tasks />, money: <Money />, boards: <Boards />, notes: <Notes />, more: <More />,
    calendar: <CalendarScreen />, habits: <Habits />, focus: <Focus />, analytics: <Analytics />,
    settings: <SettingsScreen />, goals: <Goals />, account: <Account />, themes: <Themes />,
    notifications: <Notifications />, about: <AboutScreen />
  }

  return (
    <div className="app">
      <div className="fw-ambient" aria-hidden="true" />
      {screen !== 'home' && <header className="topbar">
        <div className="brand">
          <div className="logo">FW</div>
          <div><b>FREE WAY</b><span>{t('tagline')}</span></div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {(['account', 'themes', 'notifications', 'about'] as ScreenName[]).includes(screen) && (
            <button className="icon-btn" aria-label="back" onClick={() => setScreen('settings')}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          )}
          {!online && <span className="pill">{t('offline')}</span>}
          <button className="icon-btn" aria-label={t('more')} onClick={() => setScreen('more')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="4" y="4" width="7" height="7" rx="1.6" /><rect x="13" y="4" width="7" height="7" rx="1.6" /><rect x="4" y="13" width="7" height="7" rx="1.6" /><rect x="13" y="13" width="7" height="7" rx="1.6" /></svg>
          </button>
          <button className="icon-btn" aria-label={t('search')} onClick={() => setPalette(true)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          </button>
          <button className="icon-btn" aria-label={t('settings')} onClick={() => setScreen('settings')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" /></svg>
          </button>
        </div>
      </header>}

      <main className="main">
        {/* one animation only. The old wrapper ran a framer fade (0.24s in, 0.16s out)
            with mode="wait" and then a 0.3s CSS rise on the inner div, so every tap
            showed a blank frame and then a second slide. The screen now swaps at once
            and only the new one animates in. */}
        <div className="screen" key={screen}>
          {/* the rise lives on this inner div: a transform left on .screen would
              make it the containing block for every position:fixed sheet */}
          <div className="screen-in">{screens[screen] ?? <Dashboard />}</div>
        </div>
      </main>

      <div className="fw-scrim" aria-hidden="true" />
      <nav className="fw-shelf">
        <button className={screen === 'home' ? 'on' : ''} onClick={() => setScreen('home')}>
          <Icon d="M3 10.5 12 3l9 7.5V21H3z" /><span>{t('home')}</span>
        </button>
        <button className={screen === 'tasks' ? 'on' : ''} onClick={() => setScreen('tasks')}>
          <Icon d="M4 6h16M4 12h16M4 18h10" /><span>{t('tasks')}</span>
        </button>
        <button className="cmd" aria-label={t('quickAdd')} onClick={() => setCapture(true)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        </button>
        <button className={screen === 'money' ? 'on' : ''} onClick={() => setScreen('money')}>
          <Icon d="M12 3v18M8 7h6a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h6" /><span>فلوس</span>
        </button>
        <button className={screen === 'boards' ? 'on' : ''} onClick={() => setScreen('boards')}>
          <Icon d="M4 4h5v16H4zM10.5 4h5v10h-5zM17 4h3v7h-3z" /><span>{t('boards')}</span>
        </button>
        <button className={screen === 'notes' ? 'on' : ''} onClick={() => setScreen('notes')}>
          <Icon d="M5 4h9l5 5v11H5z" /><span>{t('notes')}</span>
        </button>
      </nav>

      <TaskEditor />
      <QuickCapture />
      <Palette />
      <OfferSheet
        open={offerOpen}
        full={offerFull}
        onClose={() => { setOfferFull(false); setOfferOpen(false); saveSettings({ offerSeen: true }) }}
      />
      <Toasts />
    </div>
  )
}

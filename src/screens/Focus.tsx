import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../store'
import { useT, Ring, Stagger, StaggerItem } from '../ui'
import { uid, sameDay, ymd } from '../core'

const KEY = 'freeway.focus'

// the Android foreground service keeps the countdown alive and shows it in the
// notification shade; on the web these are no-ops
const bridge = () => (window as any).FreeWayNative
const nativeStart = (endsAt: number, label: string) => { try { bridge()?.startFocus?.(Math.round(endsAt), label) } catch { } }
const nativeStop = () => { try { bridge()?.stopFocus?.() } catch { } }

interface Running { startedAt: number; endsAt: number; mode: 'focus' | 'break'; taskId?: string; paused: boolean; remaining: number; total: number }

export function Focus() {
  const t = useT()
  const { tasks, sessions, settings, addSession, notify, saveSettings } = useApp()
  const [run, setRun] = useState<Running | null>(() => {
    try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null } catch { return null }
  })
  const [left, setLeft] = useState(0)
  const [taskId, setTaskId] = useState<string>('')
  const beep = useRef<number | null>(null)

  useEffect(() => {
    if (run) localStorage.setItem(KEY, JSON.stringify(run))
    else localStorage.removeItem(KEY)
  }, [run])

  useEffect(() => {
    if (!run) return
    const tick = () => {
      const remaining = run.paused ? run.remaining : Math.max(0, run.endsAt - Date.now())
      setLeft(remaining)
      if (remaining <= 0 && !run.paused) {
        const started = new Date(run.startedAt)
        const minutes = Math.round((run.total - remaining) / 60000)
        addSession({
          id: uid(), taskId: run.taskId, startedAt: started.toISOString(), endedAt: new Date().toISOString(),
          minutes: Math.max(1, minutes), mode: run.mode
        })
        notify(run.mode === 'focus' ? 'خلصت جلسة تركيز' : 'خلصت الراحة')
        if ('Notification' in window && Notification.permission === 'granted') {
          try { new Notification('FREE WAY', { body: run.mode === 'focus' ? 'خلصت جلسة التركيز' : 'خلص وقت الراحة' }) } catch { /* ignore */ }
        }
        nativeStop()
        setRun(null)
        setLeft(0)
      }
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [run, addSession, notify])

  const label = () => {
    const tk = tasks.find(x => x.id === taskId)
    return tk ? tk.title : 'FREE WAY'
  }
  const start = (mode: 'focus' | 'break', minutes: number) => {
    const now = Date.now()
    setRun({ startedAt: now, endsAt: now + minutes * 60000, mode, taskId: taskId || undefined, paused: false, remaining: minutes * 60000, total: minutes * 60000 })
    nativeStart(now + minutes * 60000, label())
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => { })
  }
  const togglePause = () => {
    if (!run) return
    if (run.paused) {
      setRun({ ...run, paused: false, endsAt: Date.now() + run.remaining })
      nativeStart(Date.now() + run.remaining, label())
    } else {
      setRun({ ...run, paused: true, remaining: Math.max(0, run.endsAt - Date.now()) })
      nativeStop()
    }
  }
  const stop = () => {
    if (run) {
      const minutes = Math.round((run.total - Math.max(0, run.endsAt - Date.now())) / 60000)
      if (minutes >= 1) {
        addSession({
          id: uid(), taskId: run.taskId, startedAt: new Date(run.startedAt).toISOString(),
          endedAt: new Date().toISOString(), minutes, mode: run.mode
        })
      }
    }
    nativeStop()
    setRun(null); setLeft(0)
  }

  const total = run?.total ?? settings.focusMinutes * 60000
  const pct = run ? Math.round(((total - left) / total) * 100) : 0
  const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000)

  const todaySessions = sessions.filter(s => s.mode === 'focus' && sameDay(s.startedAt, ymd(new Date())))
  const todayMinutes = todaySessions.reduce((a, s) => a + s.minutes, 0)
  const targetPct = Math.min(100, Math.round((todayMinutes / Math.max(1, settings.dailyFocusTarget)) * 100))

  const presets = useMemo(() => ([
    { label: '25 / 5', focus: 25, brk: 5 },
    { label: '50 / 10', focus: 50, brk: 10 }
  ]), [])

  return (
    <div>
      <div className="hello" style={{ marginBottom: 10 }}>
        <h1>{t('focus')}</h1>
        <p>{todayMinutes} {t('minutes')} {t('today')} · {t('target')} {settings.dailyFocusTarget} {t('minutes')}</p>
      </div>

      <div className="card">
        <div className="focus-wrap">
          <div className="timer">
            <svg width="250" height="250" style={{ position: 'absolute', transform: 'rotate(-90deg)' }}>
              <circle cx="125" cy="125" r="112" stroke="var(--surface-2)" strokeWidth="12" fill="none" />
              <circle cx="125" cy="125" r="112" stroke="var(--accent)" strokeWidth="12" fill="none" strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 112} strokeDashoffset={2 * Math.PI * 112 * (1 - pct / 100)} />
            </svg>
            <div style={{ textAlign: 'center' }}>
              <div className="t">{String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}</div>
              <div className="lbl">{run ? (run.mode === 'focus' ? t('focusTimer') : t('breakTime')) : t('startFocus')}</div>
            </div>
          </div>

          {!run ? (
            <>
              <div className="chips" style={{ justifyContent: 'center', marginTop: 16 }}>
                {presets.map(p => (
                  <button key={p.label} className="btn primary" onClick={() => start('focus', p.focus)}>{p.label}</button>
                ))}
                <button className="btn" onClick={() => start('focus', settings.focusMinutes)}>{settings.focusMinutes} {t('minutes')}</button>
              </div>
              <div style={{ width: '100%', marginTop: 16 }}>
                <div className="field" style={{ margin: 0 }}>
                  <label>{t('linkedTasks')}</label>
                  <select value={taskId} onChange={e => setTaskId(e.target.value)}>
                    <option value="">{t('none')}</option>
                    {tasks.filter(x => x.status !== 'done' && x.status !== 'archived').map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
                  </select>
                </div>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', gap: 9, marginTop: 18, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className="btn" onClick={togglePause}>{run.paused ? t('resume') : t('pause')}</button>
              <button className="btn" onClick={() => start(run.mode === 'focus' ? 'break' : 'focus', run.mode === 'focus' ? settings.breakMinutes : settings.focusMinutes)}>{t('breakTime')}</button>
              <button className="btn danger" onClick={stop}>{t('stop')}</button>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="h-row"><h3>{t('todayFocus')}</h3><span className="pill accent">{todayMinutes} {t('minutes')}</span></div>
        <div className="proj-bar"><i style={{ width: targetPct + '%' }} /></div>
        <div className="muted" style={{ marginTop: 8 }}>{todaySessions.length} {t('sessions')} · {t('target')} {settings.dailyFocusTarget} {t('minutes')}</div>
        <div className="chips" style={{ marginTop: 12 }}>
          {[25, 50, 90].map(m => (
            <button key={m} className={'chip' + (settings.focusMinutes === m ? ' on' : '')}
              onClick={() => saveSettings({ focusMinutes: m, focusPreset: m === 25 ? '25/5' : m === 50 ? '50/10' : 'custom' })}>
              {m} {t('minutes')}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="h-row"><h3>{t('sessions')}</h3><span className="muted">{todaySessions.length}</span></div>
        {todaySessions.length === 0 && <div className="empty">{t('empty')}</div>}
        <Stagger>
        {todaySessions.slice().reverse().map(s => (
          <StaggerItem key={s.id} className="agenda-item">
            <span className="tm">{new Date(s.startedAt).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })}</span>
            <span style={{ flex: 1 }}>{tasks.find(x => x.id === s.taskId)?.title ?? t('focusTimer')}</span>
            <span className="pill">{s.minutes} {t('minutes')}</span>
          </StaggerItem>
        ))}
        </Stagger>
      </div>
    </div>
  )
}

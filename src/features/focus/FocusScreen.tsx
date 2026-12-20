import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { Icon } from '../../design/icons'
import { Btn, Card, IconBtn, ScreenHead, SectionHead } from '../../design/primitives'
import { SwipeRow } from '../../design/swipe'
import { useSettings, useTasks } from '../../data/live'
import { addSession, removeSession, saveSettings } from '../../data/repo'
import { useToast } from '../../app/toast'
import type { FocusSession } from '../../core'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core'
import {
  RUN_KEY,
  focusStreak,
  lastSeven,
  loadRun,
  minutesToday,
  mmss,
  pctOf,
  remainingOf,
  runProgress,
  sessionsToday,
  toSession,
  type FocusRun
} from './selectors'
import './focus.css'

const PRESETS = [
  { label: '٢٥ / ٥', focus: 25, brk: 5 },
  { label: '٥٠ / ١٠', focus: 50, brk: 10 },
  { label: '٩٠ / ١٥', focus: 90, brk: 15 }
]

export default function FocusScreen() {
  const navigate = useNavigate()
  const settings = useSettings()
  const tasks = useTasks()
  const push = useToast(s => s.push)
  const sessions = useLiveQuery(() => db.sessions.toArray(), [], undefined as FocusSession[] | undefined)

  const now = new Date()
  const [run, setRun] = useState<FocusRun | null>(() => loadRun(localStorage.getItem(RUN_KEY)))
  const [tick, setTick] = useState(0)
  const [taskId, setTaskId] = useState('')
  const [custom, setCustom] = useState('')
  const [zen, setZen] = useState(false)
  const finishing = useRef(false)

  useEffect(() => {
    if (!zen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zen])

  // a running timer repaints once a second; nothing else in the app does
  useEffect(() => {
    if (!run || run.paused) return
    const id = window.setInterval(() => setTick(t => t + 1), 1000)
    return () => window.clearInterval(id)
  }, [run])

  useEffect(() => {
    if (run) localStorage.setItem(RUN_KEY, JSON.stringify(run))
    else localStorage.removeItem(RUN_KEY)
  }, [run])

  // the run finishes on its own, even if the phone was asleep
  useEffect(() => {
    if (!run || run.paused || finishing.current) return
    if (remainingOf(run) > 0) return
    finishing.current = true
    const session = toSession(run)
    void (async () => {
      try {
        if (session) await addSession(session)
        push(run.mode === 'focus' ? 'خلصت جلسة التركيز' : 'خلص وقت الراحة')
      } catch {
        push('الجلسة خلصت بس معرفناش نحفظها')
      } finally {
        finishing.current = false
        setRun(null)
        setZen(false)
      }
    })()
  }, [run, tick, push])

  const start = (mode: 'focus' | 'break', minutes: number, breakMinutes?: number) => {
    const at = Date.now()
    setRun({
      startedAt: at,
      endsAt: at + minutes * 60000,
      mode,
      taskId: mode === 'focus' ? taskId || undefined : run?.taskId,
      paused: false,
      remaining: minutes * 60000,
      total: minutes * 60000,
      breakMinutes
    })
  }

  /** Switching to a break (or back) banks the session that was running. */
  const switchMode = () => {
    if (!run) return
    const session = toSession(run)
    if (session) void addSession(session)
    if (run.mode === 'focus') start('break', run.breakMinutes ?? settings?.breakMinutes ?? 5)
    else start('focus', settings?.focusMinutes ?? 25, run.breakMinutes)
  }

  const pause = () => {
    if (!run) return
    setRun(
      run.paused
        ? { ...run, paused: false, endsAt: Date.now() + run.remaining }
        : { ...run, paused: true, remaining: remainingOf(run) }
    )
  }

  const stop = () => {
    if (!run) return
    const session = toSession(run)
    if (session) {
      void addSession(session)
      push(`اتحفظت ${session.minutes} دقيقة`)
    } else {
      push('أقل من دقيقة، فمتحسبتش جلسة')
    }
    setRun(null)
    setZen(false)
  }

  const drop = async (s: FocusSession) => {
    const copy = { ...s }
    await removeSession(s.id)
    push('اتحذفت الجلسة', {
      label: 'تراجع',
      run: () => void addSession({ ...copy, id: copy.id })
    })
  }

  const today = sessions ? minutesToday(sessions, now) : 0
  const target = settings?.dailyFocusTarget ?? 120
  const pct = pctOf(today, target)
  const left = run ? remainingOf(run) : (settings?.focusMinutes ?? 25) * 60000
  const progress = run ? runProgress(run) : 0
  const open = (tasks ?? []).filter(t => t.status !== 'done' && t.status !== 'archived')
  const todayRows = sessions ? sessionsToday(sessions, now) : []
  const week = sessions ? lastSeven(sessions, now) : []
  const streak = sessions ? focusStreak(sessions, now) : 0
  const taskName = (id?: string) => (tasks ?? []).find(t => t.id === id)?.title

  const ring = (size: number, width: number, value: number) => {
    const r = (size - width) / 2
    const c = 2 * Math.PI * r
    return (
      <svg width={size} height={size} className="fw-focus__svg" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fw-fill-2)" strokeWidth={width} />
        {value > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#fw-focus-grad-${size})`}
            strokeWidth={width}
            strokeLinecap="round"
            strokeDasharray={`${(c * value) / 100} ${c}`}
          />
        )}
        <defs>
          <linearGradient id={`fw-focus-grad-${size}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F7D9A0" />
            <stop offset="100%" stopColor="#D9A24A" />
          </linearGradient>
        </defs>
      </svg>
    )
  }

  return (
    <div className="fw-focus">
      <ScreenHead
        kicker="FREE WAY"
        title="التركيز"
        trail={
          <div className="fw-inline">
            <IconBtn label="وضع بلا تشتيت" onClick={() => setZen(true)}>
              <Icon.sun size={18} />
            </IconBtn>
            <IconBtn label="العادات" onClick={() => navigate('/habits')}>
              <Icon.heart size={18} />
            </IconBtn>
          </div>
        }
      />

      <Card className="fw-card fw-focus__card">
        <div className="fw-focus__ring">
          {ring(196, 12, progress)}
          <div className="fw-focus__mid">
            <div className="fw-focus__t">{mmss(left)}</div>
            <div className="fw-focus__l">
              {run ? (run.mode === 'focus' ? 'جلسة تركيز' : 'وقت راحة') : 'ابدأ جلسة'}
            </div>
          </div>
        </div>

        {run ? (
          <>
            {run.taskId && <div className="fw-focus__task">{taskName(run.taskId)}</div>}
            <div className="fw-focus__acts">
              <Btn kind="primary" onClick={pause}>
                {run.paused ? <Icon.play size={16} /> : <Icon.pause size={16} />}
                {run.paused ? 'كمّل' : 'وقفة'}
              </Btn>
              <Btn onClick={switchMode}>
                {run.mode === 'focus' ? 'راحة قصيرة' : 'ارجع للتركيز'}
              </Btn>
              <Btn kind="ghost" onClick={stop}>
                <Icon.stop size={15} /> خلاص
              </Btn>
            </div>
          </>
        ) : (
          <>
            <div className="fw-focus__presets">
              {PRESETS.map(p => (
                <button
                  key={p.label}
                  type="button"
                  className="fw-focus__preset"
                  onClick={() => start('focus', p.focus, p.brk)}
                >
                  <b>{p.label}</b>
                  <span>دقيقة</span>
                </button>
              ))}
            </div>
            <div className="fw-editor__line">
              <input
                type="number"
                min={1}
                max={240}
                className="fw-input fw-input--sm"
                value={custom}
                onChange={e => setCustom(e.target.value)}
                placeholder="دقايق"
                aria-label="مدة مخصصة بالدقايق"
              />
              <Btn
                kind="plain"
                disabled={!Number(custom) || Number(custom) < 1}
                onClick={() => start('focus', Math.min(240, Math.max(1, Math.round(Number(custom)))))}
              >
                ابدأ بمدة مخصصة
              </Btn>
            </div>
            {open.length > 0 && (
              <select
                className="fw-input fw-input--sm fw-focus__sel"
                value={taskId}
                onChange={e => setTaskId(e.target.value)}
                aria-label="اربط الجلسة بمهمة"
              >
                <option value="">من غير مهمة</option>
                {open.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
      </Card>

      <Card className="fw-card fw-focus__today">
        <div className="fw-focus__row">
          <span className="fw-focus__k">النهاردة</span>
          <span className="fw-focus__v">
            {today} من {target} دقيقة
          </span>
        </div>
        <div className="fw-bar">
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="fw-focus__row fw-focus__row--muted">
          <span>{todayRows.length} جلسة</span>
          <span>{streak > 0 ? `ستريك ${streak} يوم` : 'لسه مفيش ستريك'}</span>
        </div>

        <div className="fw-focus__week">
          {week.map(d => {
            const h = d.minutes > 0 ? Math.max(6, Math.min(100, pctOf(d.minutes, Math.max(30, target)))) : 0
            return (
              <div className={`fw-focus__day${d.future ? ' is-future' : ''}`} key={d.date} title={`${d.minutes} دقيقة`}>
                <div className="fw-focus__track">
                  <i className={d.today ? 'is-today' : ''} style={{ height: `${h}%` }} />
                </div>
                <span>{d.label}</span>
              </div>
            )
          })}
        </div>

        <div className="fw-editor__row">
          <span className="fw-editor__k">هدفك اليومي</span>
          <div className="fw-chips">
            {[60, 120, 180, 240].map(m => (
              <button
                key={m}
                type="button"
                className={`fw-chip${target === m ? ' fw-chip--gold' : ''}`}
                onClick={() => void saveSettings({ dailyFocusTarget: m })}
                aria-pressed={target === m}
              >
                {m} د
              </button>
            ))}
          </div>
        </div>
      </Card>

      <SectionHead title="جلسات النهاردة" action={<span className="fw-sec__l">{todayRows.length}</span>} />

      {todayRows.length === 0 ? (
        <Card>
          <span className="fw-meta">لسه مفيش جلسات النهاردة. ابدأ واحدة، وكل دقيقة بتتحسب لوحدها.</span>
        </Card>
      ) : (
        <Card className="fw-card fw-focus__list">
          {todayRows.map(s => (
            <SwipeRow key={s.id} onDelete={() => void drop(s)} label="احذف الجلسة">
              <div className="fw-focus__sess">
                <span className="fw-focus__sess-t">
                  {new Date(s.startedAt).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })}
                </span>
                <span className="fw-focus__sess-n">{taskName(s.taskId) ?? 'جلسة تركيز'}</span>
                <span className="fw-focus__sess-m">{s.minutes} د</span>
              </div>
            </SwipeRow>
          ))}
        </Card>
      )}

      {zen &&
        createPortal(
        <div className="fw-zen" role="dialog" aria-modal="true" aria-label="وضع التركيز">
          <button type="button" className="fw-zen__x" onClick={() => setZen(false)} aria-label="اقفل وضع التركيز">
            <Icon.close size={18} />
          </button>
          <div className="fw-zen__ring">
            {ring(240, 14, progress)}
            <div className="fw-focus__mid">
              <div className="fw-focus__t">{mmss(left)}</div>
              <div className="fw-focus__l">{run ? (run.mode === 'focus' ? 'تركيز' : 'راحة') : 'ابدأ جلسة'}</div>
            </div>
          </div>
          {run ? (
            <div className="fw-focus__acts">
              <Btn kind="primary" onClick={pause}>
                {run.paused ? 'كمّل' : 'وقفة'}
              </Btn>
              <Btn kind="ghost" onClick={stop}>
                خلاص
              </Btn>
            </div>
          ) : (
            <Btn kind="primary" onClick={() => start('focus', settings?.focusMinutes ?? 25)}>
              ابدأ {settings?.focusMinutes ?? 25} دقيقة
            </Btn>
          )}
          <p className="fw-zen__hint">الشاشة دي بتخفي كل حاجة غير العدّاد.</p>
        </div>,
        document.body
      )}
    </div>
  )
}

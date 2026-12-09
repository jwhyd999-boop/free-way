import { useMemo } from 'react'
import { FwIcon } from '../icons'
import { useApp } from '../store'
import { useAuth, displayName } from '../auth'
import { useNav } from '../nav'
import { useT, Ring, fmtDate, EmptyState } from '../ui'
import { recommend, sameDay, ymd } from '../core'
import { availableMinutes, conflictTaskIds, overdueTaskIds } from '../engine'
import { useSpotsLeft } from '../entitlement'
import { iconName } from '../icons'

const Mark = ({ size }: { size?: 'lg' }) => (
  <span className={'fw-mark' + (size === 'lg' ? ' lg' : '')}>
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M7 25c0-8.5 4.5-13 12-13h3.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M18 6.5 24 12l-6 5.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </span>
)

export function Today() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  // the launch offer card is only for someone who has not seen the offer yet
  const offerSeen = useApp(s => s.settings.offerSeen)
  const left = useSpotsLeft()
  const { tasks, habits, habitLogs, events, sessions, settings, toggleHabit } = useApp()
  const { openTask, setScreen, setPalette, setNewTask, setOfferOpen } = useNav()
  const { user } = useAuth()

  const now = new Date()
  const dayKey = ymd(now)
  const doneToday = tasks.filter(x => x.completedAt && sameDay(x.completedAt, dayKey))
  const openToday = tasks.filter(x => x.status !== 'done' && x.status !== 'archived' && x.dueAt && sameDay(x.dueAt, dayKey))
  const overdueIds = overdueTaskIds(tasks, now)
  const overdue = tasks.filter(x => overdueIds.has(x.id))
  const denom = doneToday.length + openToday.length + overdue.length
  const pct = denom ? Math.round((doneToday.length / denom) * 100) : 0

  const freeMinutes = useMemo(() => {
    // capacity comes from the ported Super Productivity work-hours rule; what is
    // left of today is capacity minus the hours already gone and today's meetings.
    const capacity = availableMinutes(settings, dayKey)
    const [sh, sm] = settings.workStart.split(':').map(Number)
    const startMs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh, sm).getTime()
    const elapsed = Math.max(0, (now.getTime() - startMs) / 60000)
    const busy = events.filter(e => sameDay(e.startAt, dayKey)).reduce((a, e) => a + (new Date(e.endAt).getTime() - new Date(e.startAt).getTime()) / 60000, 0)
    return Math.max(0, Math.round(Math.min(capacity, capacity - elapsed) - busy))
  }, [events, settings, dayKey])

  const planConflicts = useMemo(() => conflictTaskIds(tasks, now), [tasks])

  const plan = useMemo(() => recommend(tasks, { now, freeMinutesToday: freeMinutes, weights: settings.weights }), [tasks, freeMinutes, settings.weights])
  const top = plan[0]

  const dayPct = useMemo(() => {
    const [sh, sm] = settings.workStart.split(':').map(Number)
    const [eh, em] = settings.workEnd.split(':').map(Number)
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), sh, sm).getTime()
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), eh, em).getTime()
    if (end <= start) return 0
    return Math.min(100, Math.max(0, Math.round(((now.getTime() - start) / (end - start)) * 100)))
  }, [settings.workStart, settings.workEnd])

  const nick = displayName(user?.profile.name === user?.email.split('@')[0] ? '' : user?.profile.name, lang, user?.profile.nameAr)
  const base = now.getHours() < 12
    ? (lang === 'ar' ? 'صباح الخير' : 'Good morning')
    : now.getHours() < 18
      ? (lang === 'ar' ? 'مساء الخير' : 'Good afternoon')
      : (lang === 'ar' ? 'مساء الخير' : 'Good evening')
  const greeting = nick ? (lang === 'ar' ? `${base} يا ${nick}` : `${base}, ${nick}`) : base
  const dateLabel = now.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' })
  const todayHabits = habits.filter(h => !h.archived)
  const isDone = (id: string) => habitLogs.some(l => l.habitId === id && l.date === dayKey)
  const focusMin = sessions.filter(s => s.mode === 'focus' && sameDay(s.startedAt, dayKey)).reduce((x, s) => x + s.minutes, 0)

  return (
    <div className="fw-today fw-stagger fw-main-pad">
      <header className="fw-hero">
        <div className="row">
          <Mark />
          <div>
            <div className="word">FREE WAY</div>
            <div style={{ fontSize: 'var(--fw-micro)', color: 'var(--muted)', fontWeight: 700 }}>
              {tasks.length === 0
                ? (lang === 'ar' ? 'صفحة بيضا — ابدأ اللي انت عايزه' : 'a blank page — start anywhere')
                : freeMinutes > 0
                  ? `${freeMinutes} ${lang === 'ar' ? 'دقيقة فاضلة النهاردة' : 'free minutes today'}`
                  : (lang === 'ar' ? 'وقت الشغل خلص النهاردة' : 'work hours are done')}
            </div>
          </div>
        </div>
        <div style={{ position: 'absolute', insetInlineEnd: 'var(--fw-4)', top: 'var(--fw-2)', display: 'flex', gap: 6 }}>
          <button className="fw-btn ghost" style={{ padding: '8px 10px' }} aria-label="search" onClick={() => setPalette(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          </button>
          <button className="fw-btn ghost" style={{ padding: '8px 10px' }} aria-label={lang === 'ar' ? 'المزيد' : 'More'} onClick={() => setScreen('more')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="4" y="4" width="7" height="7" rx="1.6" /><rect x="13" y="4" width="7" height="7" rx="1.6" /><rect x="4" y="13" width="7" height="7" rx="1.6" /><rect x="13" y="13" width="7" height="7" rx="1.6" /></svg>
          </button>
          <button className="fw-btn ghost" style={{ padding: '8px 10px' }} aria-label="settings" onClick={() => setScreen('settings')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2" /></svg>
          </button>
        </div>
        <h1>{greeting}</h1>
        <div className="date">{dateLabel}</div>

        {tasks.length > 0 && (
          <div className="fw-scrub">
            <div className="track"><div className="fill" style={{ width: dayPct + '%' }} /></div>
            <div className="labels">
              <span>{settings.workStart}</span>
              <span>{lang === 'ar' ? `اليوم مشي ${dayPct}%` : `${dayPct}% of the day gone`}</span>
              <span>{settings.workEnd}</span>
            </div>
          </div>
        )}
      </header>

      {tasks.length === 0 && (
        <EmptyState
          icon="today"
          title={lang === 'ar' ? 'يومك فاضي — وده حلو' : 'Your day is empty — and that is fine'}
          hint={lang === 'ar'
            ? 'ابدأ بأول مهمة. تقدر تتكلم بدل ما تكتب: «بكرة ٣ العصر اجتماع».'
            : 'Start with your first task. You can speak instead of typing: "tomorrow 3pm meeting".'}
          action={lang === 'ar' ? 'أضف أول مهمة' : 'Add your first task'}
          onAction={() => setNewTask(true)} />
      )}

      {tasks.length > 0 && (<>
      {top ? (
        <section className="fw-card hero fw-focus">
          <div className="eyebrow">{lang === 'ar' ? 'أهم حاجة دلوقتي' : 'the one thing now'}</div>
          <div className="title">{top.task.title}</div>
          <div className="why">
            {top.task.estimateMin ? `${top.task.estimateMin} ${t('minutes')} · ` : ''}
            {top.task.dueAt ? fmtDate(top.task.dueAt, lang) + ' · ' : ''}
            {lang === 'ar' ? `طاقة ${top.score}٪` : `priority ${top.score}`}
          </div>
          <div className="actions">
            <button className="fw-btn primary" style={{ flex: 1 }} onClick={() => setScreen('focus')}>{t('start')}</button>
            <button className="fw-btn ghost" onClick={() => openTask(top.task.id)}>{t('edit')}</button>
          </div>
        </section>
      ) : null}

      <section className="fw-card">
        <div className="fw-ringwrap">
          <div className="fw-ring"><Ring value={pct} size={92} stroke={10} /></div>
          <div style={{ flex: 1 }}>
            <h3>{t('progress')}</h3>
            <div className="sub">
              {doneToday.length} {t('doneCount')} · {openToday.length} {t('remaining')} · {overdue.length} {t('overdue')}
            </div>
            <div className="fw-stats">
              <div className="fw-stat"><b>{doneToday.length}</b><span>{t('doneCount')}</span></div>
              <div className="fw-stat"><b>{openToday.length}</b><span>{t('remaining')}</span></div>
              <div className="fw-stat"><b>{Math.round(focusMin)}</b><span>{lang === 'ar' ? 'تركيز' : 'focus'}</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="fw-card">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <h3>{t('plan')}</h3>
          <button className="fw-btn ghost" style={{ padding: '7px 12px', fontSize: 'var(--fw-meta)' }} onClick={() => setScreen('tasks')}>
            {t('allTasks')}
          </button>
        </div>
        {plan.some(s => planConflicts.has(s.task.id)) && (
          <div className="pill pink" style={{ display: 'inline-block', marginTop: 10 }}>
            <FwIcon name="bolt" size={12} /> {t('conflict')} · {plan.filter(s => planConflicts.has(s.task.id)).length}
          </div>
        )}
        <div style={{ marginTop: 'var(--fw-2)' }}>
          {plan.slice(0, 4).map((s, i) => (
            <div className="fw-row" key={s.task.id}>
              <div className="idx">{i + 1}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="t">{s.task.title}</div>
                <div className="m">
                  {s.why[0] || (lang === 'ar' ? 'أعلى تقييم النهاردة' : 'top score today')}
                  {s.task.estimateMin ? ` · ${s.task.estimateMin} ${t('minutes')}` : ''}
                </div>
              </div>
              <button className="fw-btn ghost" style={{ padding: '8px 12px', fontSize: 'var(--fw-meta)' }} onClick={() => openTask(s.task.id)}>
                {t('edit')}
              </button>
            </div>
          ))}
        </div>
      </section>

      </>)}
      {!offerSeen && (
      <section className="fw-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="ic" style={{ color: 'var(--accent)' }}><FwIcon name="gift" size={18} /></span>
          <b style={{ fontSize: 14, flex: 1, minWidth: 0 }}>{lang === 'ar' ? 'عرض الإطلاق' : 'Launch offer'}</b>
          <button className="fw-btn ghost" style={{ padding: '8px 12px', fontSize: 'var(--fw-meta)' }} onClick={() => setOfferOpen(true)}>
            {lang === 'ar' ? 'شوف العرض' : 'See offer'}
          </button>
        </div>
        <div className="sub" style={{ marginTop: 6, whiteSpace: 'nowrap' }}>
          {lang === 'ar'
            ? `أول ١٠ مشتركين سنة مجاناً · فاضل ${left} من 10`
            : `First 10 members get a free year · ${left} of 10 left`}
        </div>
      </section>
      )}

      <section className="fw-card">
        <h3>{t('habitsToday')}</h3>
        <div className="fw-strip" style={{ marginTop: 'var(--fw-3)' }}>
          {!todayHabits.length && (
            <button className="fw-btn ghost" style={{ padding: '9px 14px', fontSize: 'var(--fw-meta)' }} onClick={() => setScreen('habits')}>
              {lang === 'ar' ? '+ أضف أول عادة' : '+ Add your first habit'}
            </button>
          )}
          {todayHabits.map(h => (
            <button key={h.id} className={'fw-habit' + (isDone(h.id) ? ' on' : '')} onClick={() => toggleHabit(h.id)}>
              <FwIcon name={iconName(h.icon)} size={14} /> {h.name} {isDone(h.id) ? <FwIcon name="check" size={13} /> : ''}
            </button>
          ))}
        </div>
      </section>

      <section className="fw-card glass">
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <h3>{t('agenda')}</h3>
          <button className="fw-btn ghost" style={{ padding: '7px 12px', fontSize: 'var(--fw-meta)' }} onClick={() => setScreen('calendar')}>
            {t('calendar')}
          </button>
        </div>
        <div style={{ marginTop: 'var(--fw-2)' }}>
          {events.filter(e => sameDay(e.startAt, dayKey)).slice(0, 3).map(e => (
            <div className="fw-row" key={e.id}>
              <div className="idx time">
                {new Date(e.startAt).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit' })}
              </div>
              <div style={{ flex: 1 }}><div className="t">{e.title}</div></div>
            </div>
          ))}
          {events.filter(e => sameDay(e.startAt, dayKey)).length === 0 && (
            <div className="sub" style={{ marginTop: 6 }}>{lang === 'ar' ? 'مفيش أحداث النهاردة' : 'No events today'}</div>
          )}
        </div>
      </section>
    </div>
  )
}

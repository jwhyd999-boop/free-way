import { useMemo, useState, type ReactElement } from 'react'
import { useApp } from '../store'
import { useAuth, displayName } from '../auth'
import { useNav } from '../nav'
import { FwIcon } from '../icons'
import { iconName } from '../icons'
import { useT, Ring, TaskRow, fmtDate, Stagger, StaggerItem } from '../ui'
import { analytics, buildDayPlan, recommend, sameDay, today, ymd } from '../core'

export function Dashboard() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { tasks, projects, habits, habitLogs, sessions, events, settings, saveSettings, toggleHabit, saveEvent } = useApp()
  const { openTask, setScreen } = useNav()
  const { user } = useAuth()
  const [editWidgets, setEditWidgets] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)

  const now = new Date()
  const dayKey = ymd(now)
  const doneToday = tasks.filter(x => x.completedAt && sameDay(x.completedAt, dayKey))
  const openToday = tasks.filter(x => x.status !== 'done' && x.status !== 'archived' && x.dueAt && sameDay(x.dueAt, dayKey))
  const overdue = tasks.filter(x => x.status !== 'done' && x.status !== 'archived' && x.dueAt && new Date(x.dueAt) < now && !sameDay(x.dueAt, dayKey))
  const denom = doneToday.length + openToday.length + overdue.length
  const pct = denom ? Math.round((doneToday.length / denom) * 100) : 0

  const freeMinutes = useMemo(() => {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(settings.workStart.split(':')[0]), Number(settings.workStart.split(':')[1]))
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(settings.workEnd.split(':')[0]), Number(settings.workEnd.split(':')[1]))
    const busy = events.filter(e => sameDay(e.startAt, dayKey)).reduce((a, e) => a + (new Date(e.endAt).getTime() - new Date(e.startAt).getTime()) / 60000, 0)
    return Math.max(30, Math.round((end.getTime() - Math.max(start.getTime(), now.getTime())) / 60000 - busy))
  }, [events, settings.workStart, settings.workEnd, dayKey, now])

  const plan = useMemo(() => recommend(tasks, { now, freeMinutesToday: freeMinutes, weights: settings.weights }), [tasks, freeMinutes, settings.weights, now])
  const agenda = useMemo(() => {
    const evs = events.filter(e => sameDay(e.startAt, dayKey)).map(e => ({ id: e.id, title: e.title, at: e.startAt, kind: 'event' as const }))
    const ts = tasks.filter(x => x.dueAt && sameDay(x.dueAt, dayKey) && x.status !== 'archived').map(x => ({ id: x.id, title: x.title, at: x.dueAt!, kind: 'task' as const }))
    return [...evs, ...ts].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
  }, [events, tasks, dayKey])

  const a = analytics(tasks, sessions, habits, habitLogs, 7)
  const todayHabits = habits.filter(h => !h.archived)
  const todayFocus = sessions.filter(s => s.mode === 'focus' && sameDay(s.startedAt, dayKey)).reduce((x, s) => x + s.minutes, 0)
  const proposal = useMemo(() => buildDayPlan(tasks, events, settings, now), [tasks, events, settings, now])

  const nick = displayName(user?.profile.name === user?.email.split('@')[0] ? '' : user?.profile.name, lang, user?.profile.nameAr)
  const base = now.getHours() < 12 ? (lang === 'ar' ? 'صباح الخير' : 'Good morning') : now.getHours() < 18 ? (lang === 'ar' ? 'مساء الخير' : 'Good afternoon') : (lang === 'ar' ? 'مساء الخير' : 'Good evening')
  const greeting = nick ? (lang === 'ar' ? `${base} يا ${nick}` : `${base}, ${nick}`) : base
  const dateLabel = now.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' })

  const widgets = settings.widgets
  const visible = (id: string) => widgets.find(w => w.id === id)?.hidden !== true
  const move = (id: string, dir: -1 | 1) => {
    const idx = widgets.findIndex(w => w.id === id)
    const next = [...widgets]
    const target = idx + dir
    if (target < 0 || target >= next.length) return
    ;[next[idx], next[target]] = [next[target], next[idx]]
    saveSettings({ widgets: next })
  }
  const toggleHidden = (id: string) => saveSettings({ widgets: widgets.map(w => w.id === id ? { ...w, hidden: !w.hidden } : w) })

  const applyPlan = async () => {
    for (const b of proposal) {
      await saveEvent({
        id: 'plan-' + b.taskId + '-' + dayKey, title: 'تركيز: ' + (tasks.find(x => x.id === b.taskId)?.title ?? ''),
        startAt: b.start.toISOString(), endAt: b.end.toISOString(), locked: false, taskId: b.taskId
      })
    }
    setPlanOpen(false)
  }

  const W: Record<string, ReactElement> = {
    progress: (
      <div className="card" key="progress">
        <div className="ring-card">
          <Ring value={pct} />
          <div style={{ flex: 1 }}>
            <h3 style={{ fontSize: 15.5, fontWeight: 800 }}>{t('progress')}</h3>
            <div className="muted">{doneToday.length} {t('doneCount')} · {openToday.length} {t('remaining')} · {overdue.length} {t('overdue')}</div>
            <div className="stat-grid">
              <div className="stat"><b>{doneToday.length}</b><span>{t('doneCount')}</span></div>
              <div className="stat"><b>{overdue.length}</b><span>{t('overdue')}</span></div>
              <div className="stat"><b>{tasks.reduce((x, y) => x + (y.postponeCount || 0), 0)}</b><span>{t('postponed')}</span></div>
            </div>
          </div>
        </div>
      </div>
    ),
    plan: (
      <div className="card" key="plan">
        <div className="h-row">
          <h3>{t('plan')}</h3>
          <button className="pill accent" onClick={() => setScreen('tasks')}>{t('allTasks')}</button>
        </div>
        {plan.length === 0 && <div className="empty">{t('emptyTasks')}</div>}
        {plan.map((s, i) => (
          <div className="plan-item" key={s.task.id}>
            <div className="num">{i + 1}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14.5 }}>{s.task.title}</div>
              <div className="why">{t('why')} {s.why.join(' · ') || (lang === 'ar' ? 'أعلى تقييم في اليوم' : 'top score today')} · {s.score}/100</div>
              <div className="meta" style={{ display: 'flex', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
                {s.task.estimateMin ? <span className="pill">{s.task.estimateMin} {t('minutes')}</span> : null}
                {s.task.dueAt ? <span className="pill">{fmtDate(s.task.dueAt, lang)}</span> : null}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button className="btn sm primary" onClick={() => { setScreen('focus') }}>{t('start')}</button>
              <button className="btn sm" onClick={() => openTask(s.task.id)}>{t('edit')}</button>
            </div>
          </div>
        ))}
      </div>
    ),
    overdue: overdue.length ? (
      <div className="card" key="overdue">
        <div className="h-row"><h3>{t('overdue')}</h3><span className="pill pink">{overdue.length}</span></div>
        {overdue.slice(0, 4).map(x => <TaskRow key={x.id} task={x} onOpen={openTask} hot />)}
      </div>
    ) : <div key="overdue" />,
    agenda: (
      <div className="card" key="agenda">
        <div className="h-row"><h3>{t('agenda')}</h3><button className="pill" onClick={() => setScreen('calendar')}>{t('calendar')}</button></div>
        {agenda.length === 0 && <div className="empty">{t('empty')}</div>}
        <Stagger>
        {agenda.slice(0, 6).map(item => (
          <StaggerItem className="agenda-item" key={item.kind + item.id}>
            <span className="tm">{new Date(item.at).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: 'numeric', minute: '2-digit' })}</span>
            <span style={{ flex: 1 }}>{item.title}</span>
            <span className="pill">{item.kind === 'event' ? t('calendar') : t('tasks')}</span>
          </StaggerItem>
        ))}
        </Stagger>
        {settings.autoPlan && proposal.length > 0 && (
          <button className="btn block" style={{ marginTop: 10 }} onClick={() => setPlanOpen(true)}><FwIcon name="sparkles" size={16} /> {t('planProposal')}</button>
        )}
      </div>
    ),
    projects: (
      <div className="card" key="projects">
        <div className="h-row"><h3>{t('projects')}</h3><button className="pill" onClick={() => setScreen('boards')}>{t('boards')}</button></div>
        {projects.filter(p => !p.archived).map(p => {
          const pts = tasks.filter(x => x.projectId === p.id)
          const done = pts.filter(x => x.status === 'done').length
          const pctP = pts.length ? Math.round((done / pts.length) * 100) : 0
          return (
            <div key={p.id} style={{ padding: '9px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, fontWeight: 700 }}>
                <span>{p.emoji} {p.name}</span><span className="muted">{done}/{pts.length}</span>
              </div>
              <div className="proj-bar"><i style={{ width: pctP + '%', background: p.color }} /></div>
            </div>
          )
        })}
      </div>
    ),
    habits: (
      <div className="card" key="habits">
        <div className="h-row"><h3>{t('habitsToday')}</h3><button className="pill" onClick={() => setScreen('habits')}>{t('habits')}</button></div>
        {todayHabits.length === 0 && <div className="empty">{t('empty')}</div>}
        <div className="chips">
          {todayHabits.map(h => {
            const on = habitLogs.some(l => l.habitId === h.id && l.date === dayKey)
            return (
              <button key={h.id} className={'chip' + (on ? ' on' : '')} onClick={() => toggleHabit(h.id)}>
                <FwIcon name={iconName(h.icon)} size={14} /> {h.name} {on ? <FwIcon name="check" size={13} /> : ''}
              </button>
            )
          })}
        </div>
      </div>
    ),
    focus: (
      <div className="card" key="focus">
        <div className="h-row"><h3>{t('focusToday')}</h3><button className="pill" onClick={() => setScreen('focus')}>{t('focus')}</button></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Ring value={Math.min(100, (todayFocus / Math.max(1, settings.dailyFocusTarget)) * 100)} size={64} stroke={7} />
          <div>
            <div style={{ fontSize: 20, fontWeight: 900 }}>{todayFocus} <span style={{ fontSize: 12, color: 'var(--muted)' }}>{t('minutes')}</span></div>
            <div className="muted">{t('target')} {settings.dailyFocusTarget} {t('minutes')}</div>
          </div>
        </div>
      </div>
    ),
    week: (
      <div className="card" key="week">
        <div className="h-row"><h3>{t('weeklySummary')}</h3><button className="pill" onClick={() => setScreen('analytics')}>{t('analytics')}</button></div>
        <div className="stat-grid">
          <div className="stat"><b>{a.doneTotal}</b><span>{t('doneCount')}</span></div>
          <div className="stat"><b>{a.focusTotal}</b><span>{t('focus')}</span></div>
          <div className="stat"><b>{a.habitRate}%</b><span>{t('habits')}</span></div>
        </div>
        <div className="bars">
          {a.byDay.map(d => <i key={d.date} className={d.done ? 'on' : ''} style={{ height: Math.max(4, Math.min(96, d.done * 16 + d.focus / 3)) }} />)}
        </div>
      </div>
    )
  }

  const labels: Record<string, string> = {
    progress: t('progress'), plan: t('plan'), overdue: t('overdue'), agenda: t('agenda'),
    projects: t('projects'), habits: t('habitsToday'), focus: t('focusToday'), week: t('weeklySummary')
  }

  return (
    <div>
      <div className="hello">
        <h1>{greeting}</h1>
        <p>{dateLabel}</p>
      </div>

      <button className="btn sm" style={{ marginBottom: 12 }} onClick={() => setEditWidgets(v => !v)}>
        {editWidgets ? t('save') : t('widgets')}
      </button>

      {editWidgets && (
        <div className="card tight">
          {widgets.map(w => (
            <div key={w.id} className="settings-row">
              <span className="ic">{w.hidden ? <FwIcon name="ban" size={18} /> : <FwIcon name="eye" size={18} />}</span>
              <span className="lb"><b>{labels[w.id] ?? w.id}</b></span>
              <button className="btn sm" onClick={() => move(w.id, -1)} aria-label="up"><FwIcon name="arrowUp" size={14} /></button>
              <button className="btn sm" onClick={() => move(w.id, 1)} aria-label="down"><FwIcon name="arrowDown" size={14} /></button>
              <button className="btn sm" onClick={() => toggleHidden(w.id)}>{w.hidden ? t('add') : '−'}</button>
            </div>
          ))}
        </div>
      )}

      {widgets.filter(w => !w.hidden).map(w => <div key={w.id}>{W[w.id] ?? null}</div>)}

      {planOpen && (
        <div className="sheet" onClick={e => { if (e.target === e.currentTarget) setPlanOpen(false) }}>
          <div className="sheet-inner">
            <div className="grip" />
            <h2>{t('planProposal')}</h2>
            {proposal.map(b => (
              <div key={b.taskId} className="agenda-item">
                <span className="tm">{b.start.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: 'numeric', minute: '2-digit' })}</span>
                <span style={{ flex: 1 }}>
                  {tasks.find(x => x.id === b.taskId)?.title}
                  <div className="why">{b.reason}</div>
                </span>
              </div>
            ))}
            <p className="muted" style={{ margin: '10px 0' }}>{lang === 'ar' ? 'الخطة بتتضاف كبلوكات في التقويم، وتقدر تعدلها أو تمسحها في أي وقت.' : 'The plan is added as calendar blocks you can edit or delete anytime.'}</p>
            <div style={{ display: 'flex', gap: 9 }}>
              <button className="btn primary" style={{ flex: 1 }} onClick={applyPlan}>{t('applyPlan')}</button>
              <button className="btn" onClick={() => setPlanOpen(false)}>{t('cancel')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

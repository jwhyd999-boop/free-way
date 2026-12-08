import { useMemo, useState } from 'react'
import { useApp } from '../store'
import { useNav } from '../nav'
import { useT, Sheet, Field, Confirm, Stagger, StaggerItem } from '../ui'
import { addDays, findConflicts, sameDay, startOfDay, uid, ymd, type CalEvent } from '../core'
import { TimeGrid } from './TimeGrid'
import { FwIcon } from '../icons'

const AR_DOW = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س']
const EN_DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export function CalendarScreen() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { tasks, events, saveEvent, removeEvent, settings, saveTask } = useApp()
  const { openTask } = useNav()
  const [cursor, setCursor] = useState(() => startOfDay(new Date()))
  const [selected, setSelected] = useState(() => ymd(new Date()))
  const [view, setView] = useState<'month' | 'week' | 'day'>('month')
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [askDelete, setAskDelete] = useState<string | null>(null)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')

  const conflicts = useMemo(() => findConflicts(events, tasks), [events, tasks])

  const grid = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
    const offset = settings.weekStart === 6 ? (first.getDay() + 1) % 7 : first.getDay()
    const begin = addDays(first, -offset)
    const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()
    const cells = Math.ceil((offset + daysInMonth) / 7) * 7
    return Array.from({ length: cells }, (_, i) => addDays(begin, i))
  }, [cursor, settings.weekStart])

  const weekDays = useMemo(() => {
    const offset = settings.weekStart === 6 ? (cursor.getDay() + 1) % 7 : cursor.getDay()
    const begin = addDays(cursor, -offset)
    return Array.from({ length: 7 }, (_, i) => addDays(begin, i))
  }, [cursor, settings.weekStart])

  const dayItems = (key: string) => {
    const evs = events.filter(e => sameDay(e.startAt, key)).map(e => ({ id: e.id, title: e.title, at: e.startAt, end: e.endAt, kind: 'event' as const }))
    const ts = tasks.filter(x => x.dueAt && sameDay(x.dueAt, key) && x.status !== 'archived').map(x => ({ id: x.id, title: x.title, at: x.dueAt!, end: x.dueAt!, kind: 'task' as const }))
    return [...evs, ...ts].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
  }


  const localInput = (d: Date) => `${ymd(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

  const moveTask = (id: string, startMs: number) => {
    const task = tasks.find(x => x.id === id)
    if (task) saveTask({ ...task, dueAt: new Date(startMs).toISOString() })
  }

  const moveEvent = (id: string, startMs: number) => {
    const ev = events.find(x => x.id === id)
    if (!ev) return
    const dur = new Date(ev.endAt).getTime() - new Date(ev.startAt).getTime()
    saveEvent({ ...ev, startAt: new Date(startMs).toISOString(), endAt: new Date(startMs + dur).toISOString() })
  }

  const openAt = (key: string, hour: number) => {
    const d = new Date(key + 'T00:00:00')
    d.setHours(hour, 0, 0, 0)
    setStart(localInput(d))
    setEnd(localInput(new Date(d.getTime() + 3600000)))
    setOpen(true)
  }

  const addEvent = async () => {
    if (!title.trim() || !start) return
    const s = new Date(start)
    const e = end ? new Date(end) : new Date(s.getTime() + 3600000)
    const ev: CalEvent = { id: uid(), title: title.trim(), startAt: s.toISOString(), endAt: e.toISOString(), locked: true }
    await saveEvent(ev)
    setTitle(''); setStart(''); setEnd(''); setOpen(false)
  }

  const fmt = (iso: string) => new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: 'numeric', minute: '2-digit' })

  return (
    <div>
      <div className="hello" style={{ marginBottom: 10 }}>
        <h1>{t('calendar')}</h1>
        <p>{cursor.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { month: 'long', year: 'numeric' })}</p>
      </div>

      <div className="seg" style={{ marginBottom: 10 }}>
        {(['month', 'week', 'day'] as const).map(v => (
          <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{t(v === 'week' ? 'week' : v)}</button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <button className="btn sm" onClick={() => setCursor(view === 'month' ? new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1) : addDays(cursor, view === 'week' ? -7 : -1))}>‹</button>
        <button className="btn sm" onClick={() => { const d = startOfDay(new Date()); setCursor(d); setSelected(ymd(d)) }}>{t('today')}</button>
        <button className="btn sm" onClick={() => setCursor(view === 'month' ? new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1) : addDays(cursor, view === 'week' ? 7 : 1))}>›</button>
        <button className="btn sm primary" style={{ marginInlineStart: 'auto' }} onClick={() => setOpen(true)}>+ {t('add')}</button>
      </div>

      {conflicts.length > 0 && (
        <div className="card tight" style={{ background: 'var(--pink)', borderColor: 'transparent' }}>
          <b style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 4 }}><FwIcon name="warning" size={14} /> {t('conflict')}</b>
          <div className="muted" style={{ marginTop: 4 }}>{conflicts.slice(0, 2).map(c => `${c.a} · ${c.b}`).join(' | ')}</div>
        </div>
      )}

      {view === 'month' ? (
        <div className="card">
          <div className="cal-grid" style={{ marginBottom: 6 }}>
            {(settings.weekStart === 6 ? ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'] : EN_DOW.map(d => d)).map((d, i) => <div key={i} className="cal-dow">{lang === 'ar' ? d : EN_DOW[i]}</div>)}
          </div>
          <div className="cal-grid">
            {grid.map(d => {
              const key = ymd(d)
              const items = dayItems(key)
              return (
                <button key={key} className={'cal-day' + (d.getMonth() !== cursor.getMonth() ? ' out' : '') + (key === selected ? ' sel' : '') + (key === ymd(new Date()) ? ' today' : '')}
                  onClick={() => setSelected(key)}>
                  {d.getDate().toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')}
                  {items.length > 0 && <span className="dot" />}
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: '12px 8px 14px' }}>
          <div className="tg-scroll">
          <TimeGrid
            days={view === 'week' ? weekDays : [cursor]}
            events={events}
            tasks={tasks}
            lang={lang}
            onOpenTask={openTask}
            onCreate={openAt}
            onMoveTask={moveTask}
            onMoveEvent={moveEvent}
            minCol={0}
          />
          </div>
        </div>
      )}

      {view === 'month' && (
      <div className="card">
        <div className="h-row"><h3>{new Date(selected).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' })}</h3></div>
        {dayItems(selected).length === 0 && <div className="empty">{t('empty')}</div>}
        <Stagger>
        {dayItems(selected).map(it => (
          <StaggerItem key={it.kind + it.id} className="agenda-item">
            <span className="tm">{fmt(it.at)}</span>
            <span style={{ flex: 1 }}>{it.title}</span>
            {it.kind === 'task' ? <button className="pill" onClick={() => openTask(it.id)}>{t('edit')}</button>
              : <button className="pill" onClick={() => setAskDelete(it.id)} aria-label="delete"><FwIcon name="x" size={13} /></button>}
          </StaggerItem>
        ))}
        </Stagger>
      </div>

      )}

      <Sheet open={open} onClose={() => setOpen(false)} title={t('calendar')}>
        <Field label={t('title')}><input value={title} onChange={e => setTitle(e.target.value)} autoFocus /></Field>
        <div className="row2">
          <Field label={lang === 'ar' ? 'من' : 'From'}><input type="datetime-local" value={start} onChange={e => setStart(e.target.value)} /></Field>
          <Field label={lang === 'ar' ? 'إلى' : 'To'}><input type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} /></Field>
        </div>
        <button className="btn primary block" onClick={addEvent}>{t('save')}</button>
      </Sheet>
      <Confirm
        open={!!askDelete}
        title={t('delete') + '?'}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        onConfirm={() => { if (askDelete) removeEvent(askDelete); setAskDelete(null) }}
        onClose={() => setAskDelete(null)}
      />
    </div>
  )
}

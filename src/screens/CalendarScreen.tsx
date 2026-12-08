import { useMemo, useRef, useState } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import arLocale from '@fullcalendar/core/locales/ar'
import type { EventInput, EventDropArg } from '@fullcalendar/core'
import type { EventResizeDoneArg } from '@fullcalendar/interaction'
import { useApp } from '../store'
import { useNav } from '../nav'
import { useT, Sheet, Field, Confirm, Stagger, StaggerItem } from '../ui'
import { findConflicts, sameDay, uid, ymd, type CalEvent } from '../core'
import { FwIcon } from '../icons'

const VIEWS = {
  month: 'dayGridMonth',
  week: 'timeGridWeek',
  day: 'timeGridDay'
} as const

export function CalendarScreen() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { tasks, events, saveEvent, removeEvent, saveTask } = useApp()
  const { openTask } = useNav()
  const [view, setView] = useState<keyof typeof VIEWS>('month')
  const [fcView, setFcView] = useState('dayGridMonth')
  const [label, setLabel] = useState('')
  const [selected, setSelected] = useState(() => ymd(new Date()))
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [askDelete, setAskDelete] = useState<string | null>(null)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const cal = useRef<FullCalendar | null>(null)

  const conflicts = useMemo(() => findConflicts(events, tasks), [events, tasks])

  const fcEvents = useMemo<EventInput[]>(() => [
    ...events.map(e => ({
      id: 'e:' + e.id, title: e.title, start: e.startAt, end: e.endAt,
      backgroundColor: 'var(--accent)', borderColor: 'transparent', textColor: 'var(--c-white)'
    })),
    ...tasks.filter(x => x.dueAt && x.status !== 'archived').map(x => ({
      id: 't:' + x.id, title: x.title, start: x.dueAt!, allDay: false,
      backgroundColor: 'var(--accent-2, #8b5cf6)', borderColor: 'transparent', textColor: 'var(--c-white)'
    }))
  ], [events, tasks])

  const dayItems = (key: string) => {
    const evs = events.filter(e => sameDay(e.startAt, key)).map(e => ({ id: e.id, title: e.title, at: e.startAt, kind: 'event' as const }))
    const ts = tasks.filter(x => x.dueAt && sameDay(x.dueAt, key) && x.status !== 'archived').map(x => ({ id: x.id, title: x.title, at: x.dueAt!, kind: 'task' as const }))
    return [...evs, ...ts].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
  }

  const localInput = (d: Date) => `${ymd(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

  const moveTask = (id: string, startMs: number) => {
    const task = tasks.find(x => x.id === id)
    if (task) saveTask({ ...task, dueAt: new Date(startMs).toISOString() })
  }

  const moveEvent = (id: string, startMs: number, endMs?: number) => {
    const ev = events.find(x => x.id === id)
    if (!ev) return
    const dur = new Date(ev.endAt).getTime() - new Date(ev.startAt).getTime()
    saveEvent({
      ...ev,
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(endMs ?? startMs + dur).toISOString()
    })
  }

  const openAt = (d: Date) => {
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

  const onDrop = (arg: EventDropArg | EventResizeDoneArg) => {
    const id = arg.event.id
    const s = arg.event.start?.getTime()
    if (!s) return
    const e = arg.event.end?.getTime()
    if (id.startsWith('t:')) moveTask(id.slice(2), s)
    else moveEvent(id.slice(2), s, e)
    arg.revert // the store re-renders the calendar from state
  }

  const fmt = (iso: string) => new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: 'numeric', minute: '2-digit' })
  const api = () => cal.current?.getApi()

  return (
    <div>
      <div className="hello" style={{ marginBottom: 10 }}>
        <h1>{t('calendar')}</h1>
        <p>{label}</p>
      </div>

      <div className="seg" style={{ marginBottom: 10 }}>
        {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map(v => (
          <button key={v} className={view === v ? 'on' : ''}
            onClick={() => { setView(v); api()?.changeView(VIEWS[v]) }}>
            {t(v === 'week' ? 'week' : v)}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <button className="btn sm" onClick={() => api()?.prev()}>‹</button>
        <button className="btn sm" onClick={() => { api()?.today(); setSelected(ymd(new Date())) }}>{t('today')}</button>
        <button className="btn sm" onClick={() => api()?.next()}>›</button>
        <button className="btn sm primary" style={{ marginInlineStart: 'auto' }} onClick={() => openAt(new Date())}>+ {t('add')}</button>
      </div>

      {conflicts.length > 0 && (
        <div className="card tight" style={{ background: 'var(--pink)', borderColor: 'transparent' }}>
          <b style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 4 }}><FwIcon name="warning" size={14} /> {t('conflict')}</b>
          <div className="muted" style={{ marginTop: 4 }}>{conflicts.slice(0, 2).map(c => `${c.a} · ${c.b}`).join(' | ')}</div>
        </div>
      )}

      <div className="card fc-card">
        <FullCalendar
          ref={cal}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView={VIEWS.month}
          locale={lang === 'ar' ? arLocale : 'en'}
          direction={lang === 'ar' ? 'rtl' : 'ltr'}
          firstDay={6}
          headerToolbar={false}
          height="auto"
          dayMaxEventRows={2}
          fixedWeekCount={false}
          nowIndicator
          editable
          eventResizableFromStart
          events={fcEvents}
          eventDrop={onDrop}
          eventResize={onDrop}
          datesSet={info => {
            setLabel(info.view.title)
            setFcView(info.view.type)
            if (info.view.type !== 'dayGridMonth') setSelected(ymd(info.view.currentStart))
          }}
          eventDisplay={fcView === 'dayGridMonth' ? 'none' : 'auto'}
          dayCellContent={arg => {
            const isMonth = fcView === 'dayGridMonth'
            const n = isMonth ? dayItems(ymd(arg.date)).length : 0
            if (!isMonth) return arg.dayNumberText
            return (
              <div className="fc-daycell">
                <span>{arg.dayNumberText}</span>
                {n > 0 && <span className="fc-count">{n}</span>}
              </div>
            )
          }}
          dateClick={info => {
            const api = cal.current?.getApi()
            // a month cell is too small for a title, so a tap opens that day
            if (api && api.view.type === 'dayGridMonth') { setView('day'); api.changeView(VIEWS.day, info.date); return }
            openAt(info.date)
          }}
          eventClick={info => {
            const id = info.event.id
            if (id.startsWith('t:')) openTask(id.slice(2))
            else setAskDelete(id.slice(2))
          }}
        />
      </div>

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

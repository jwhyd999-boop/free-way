import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Icon } from '../../design/icons'
import { Btn, Card, Chip, Empty, Glass, IconBtn, ScreenHead, Sheet, cn } from '../../design/primitives'
import { SwipeRow } from '../../design/swipe'
import { TimeField } from '../../design/TimeField'
import { useToast } from '../../app/toast'
import { useEvents, useSettings, useTasks } from '../../data/live'
import { removeEvent, saveEvent, saveSettings } from '../../data/repo'
import type { CalColor, CalEvent, Recurrence } from '../../core'
import { longDate, ymd } from '../../core'
import {
  CAL_COLORS,
  CAL_COLOR_LABEL,
  WEEK_FULL,
  WEEK_LETTERS,
  agenda as buildAgenda,
  busyDays,
  calendarOf,
  calendarsOf,
  clock,
  conflictIds,
  dayItems,
  eventTimes,
  findConflicts,
  monthLabel,
  monthMatrix,
  occurrencesIn,
  RECURRENCE_LABEL,
  ZONE_CHOICES,
  shiftDate,
  visibleEvents,
  wallClock,
  weekLabel,
  weekOf,
  zonedToInstant
} from './selectors'
import WeekGrid from './WeekGrid'
import './calendar.css'

export default function CalendarScreen() {
  const rawEvents = useEvents()
  const tasks = useTasks()
  const settings = useSettings()
  const today = useMemo(() => new Date(), [])

  const [cursor, setCursor] = useState(() => ({
    y: today.getFullYear(),
    m: today.getMonth()
  }))
  const [selected, setSelected] = useState(() => ymd(today))
  const [sheetOpen, setSheetOpen] = useState(false)
  const [seed, setSeed] = useState<{ date: string; from: string; to: string } | null>(null)
  const [view, setView] = useState<'month' | 'week' | 'agenda'>('month')
  const push = useToast(s => s.push)

  const weeks = useMemo(() => monthMatrix(cursor.y, cursor.m, today), [cursor, today])
  const calendars = useMemo(() => calendarsOf(settings), [settings])
  const events = useMemo(() => visibleEvents(rawEvents ?? [], settings), [rawEvents, settings])
  const weekDates = useMemo(() => weekOf(selected), [selected])

  // the dots and the lists only look at the range on screen
  const range = useMemo(() => {
    if (view === 'week') return { from: weekDates[0], to: weekDates[6] }
    const flat = weeks.flat()
    return { from: flat[0].date, to: flat[flat.length - 1].date }
  }, [view, weeks, weekDates])

  const busy = useMemo(() => busyDays(events, tasks ?? [], range.from, range.to), [events, tasks, range])
  const day = useMemo(() => dayItems(events, tasks ?? [], selected), [events, tasks, selected])

  const clashes = useMemo(() => conflictIds(events), [events])
  const upcoming = useMemo(() => buildAgenda(events, tasks ?? [], ymd(today)), [events, tasks, today])
  const colorOf = (e: CalEvent) => calendarOf(e, calendars)?.color ?? 'gold'

  const shift = (delta: number) => {
    setCursor(c => {
      const d = new Date(c.y, c.m + delta, 1)
      return { y: d.getFullYear(), m: d.getMonth() }
    })
  }

  const selectedLabel = `${WEEK_FULL[(new Date(`${selected}T12:00:00`).getDay() + 1) % 7]} ${Number(selected.slice(8, 10))}`

  return (
    <div className="fw-cal">
      <ScreenHead
        kicker="FREE WAY"
        title="التقويم"
        trail={
          <IconBtn label="موعد جديد" onClick={() => setSheetOpen(true)}>
            <Icon.plusSolid size={18} />
          </IconBtn>
        }
      />

      <div className="fw-chips" role="group" aria-label="التقويمات">
        {calendars.map(c => {
          const off = (settings?.hiddenCalendars ?? []).includes(c.id)
          return (
            <Chip
              key={c.id}
              tone={off ? 'plain' : 'gold'}
              onClick={() => {
                if (!settings) return
                const hidden = new Set(settings.hiddenCalendars ?? [])
                if (off) hidden.delete(c.id)
                else hidden.add(c.id)
                void saveSettings({ ...settings, hiddenCalendars: [...hidden] })
              }}
            >
              <span className={`fw-cal__swatch is-${c.color}`} /> {c.name}
            </Chip>
          )
        })}
      </div>

      <div className="fw-chips" role="group" aria-label="طريقة العرض">
        {(
          [
            ['month', 'شهر'],
            ['week', 'أسبوع'],
            ['agenda', 'أجندة']
          ] as const
        ).map(([key, label]) => (
          <Chip key={key} tone={view === key ? 'gold' : 'plain'} onClick={() => setView(key)}>
            {label}
          </Chip>
        ))}
      </div>

      {view === 'week' && (
        <Glass className="fw-cal__card">
          <div className="fw-cal__top">
            <button
              type="button"
              className="fw-cal__nav"
              onClick={() => setSelected(shiftDate(selected, -7))}
              aria-label="الأسبوع السابق"
            >
              <ChevronRight size={18} />
            </button>
            <span className="fw-cal__month">{weekLabel(selected)}</span>
            <button
              type="button"
              className="fw-cal__nav"
              onClick={() => setSelected(shiftDate(selected, 7))}
              aria-label="الأسبوع الجاي"
            >
              <ChevronLeft size={18} />
            </button>
          </div>
          <div className="fw-cal__wk" aria-hidden="true">
            {WEEK_LETTERS.map(l => (
              <span key={l}>{l}</span>
            ))}
          </div>
          <div className="fw-cal__row">
            {weekDates.map(date => (
              <button
                key={date}
                type="button"
                className={cn('fw-cal__day', date === ymd(today) && 'is-today', date === selected && 'is-sel')}
                onClick={() => setSelected(date)}
                aria-label={`يوم ${Number(date.slice(8, 10))}`}
                aria-pressed={date === selected}
              >
                <span className="fw-num">{Number(date.slice(8, 10))}</span>
                {busy.has(date) && <span className="fw-cal__dot" />}
              </button>
            ))}
          </div>
        </Glass>
      )}

      {view === 'week' && (
        <Card className="fw-card fw-wk__wrap">
          <WeekGrid
            dates={weekDates}
            occurrences={occurrencesIn(events, weekDates[0], weekDates[6])}
            colorOf={colorOf}
            onOpen={o => setSelected(o.startAt.slice(0, 10))}
            onCreate={(date, from, to) => {
              setSeed({ date, from, to })
              setSheetOpen(true)
            }}
            onMove={(occ, date, from) => {
              const span = new Date(occ.endAt).getTime() - new Date(occ.startAt).getTime()
              const startAt = zonedToInstant(date, from, occ.event.tz || undefined)
              void saveEvent({
                ...occ.event,
                startAt,
                endAt: new Date(new Date(startAt).getTime() + span).toISOString()
              })
            }}
            onResize={(occ, to) => {
              const day = occ.startAt.slice(0, 10)
              void saveEvent({
                ...occ.event,
                startAt: occ.startAt,
                endAt: zonedToInstant(day, to, occ.event.tz || undefined)
              })
            }}
          />
        </Card>
      )}

      {view === 'agenda' && (
        <>
          {upcoming.length === 0 ? (
            <Card>
              <Empty
                icon={<Icon.today size={22} />}
                title="مفيش حاجة جاية"
                sub="مفيش مواعيد ولا مهام في الـ٣٠ يوم الجايين."
                action={
                  <Btn kind="primary" onClick={() => setSheetOpen(true)}>
                    ضيف موعد
                  </Btn>
                }
              />
            </Card>
          ) : (
            upcoming.map(d => (
              <div key={d.date} className="fw-cal__agenda">
                <div className="fw-sec">
                  <span className="fw-sec__t">
                    {d.date === ymd(today)
                      ? 'النهاردة'
                      : `${WEEK_FULL[(new Date(`${d.date}T12:00:00`).getDay() + 1) % 7]} ${Number(d.date.slice(8, 10))}`}
                  </span>
                </div>
                <Card className="fw-card fw-cal__list">
                  {d.events.map(o => (
                    <div className="fw-cal__item" key={o.key}>
                      <span className="fw-cal__h fw-num">{wallClock(o.startAt, o.event.tz)}</span>
                      <span className={`fw-cal__bar is-${colorOf(o.event)}`} />
                      <span className="fw-cal__tx">
                        <span className="fw-cal__tt">{o.event.title}</span>
                        <span className="fw-cal__mm">لحد {wallClock(o.endAt, o.event.tz)}</span>
                      </span>
                      {clashes.has(o.event.id) && <span className="fw-cal__clash">تعارض</span>}
                    </div>
                  ))}
                  {d.tasks.map(t => (
                    <div className="fw-cal__item" key={t.id}>
                      <span className="fw-cal__h fw-num">{t.startAt ? clock(t.startAt) : '—'}</span>
                      <span className="fw-cal__bar" />
                      <span className="fw-cal__tx">
                        <span className="fw-cal__tt">{t.title}</span>
                        <span className="fw-cal__mm">مهمة</span>
                      </span>
                    </div>
                  ))}
                </Card>
              </div>
            ))
          )}
        </>
      )}

      {view === 'month' && (
        <Glass className="fw-cal__card">
          <div className="fw-cal__top">
            <button type="button" className="fw-cal__nav" onClick={() => shift(-1)} aria-label="الشهر السابق">
              <ChevronRight size={18} />
            </button>
            <span className="fw-cal__month">{monthLabel(cursor.y, cursor.m)}</span>
            <button type="button" className="fw-cal__nav" onClick={() => shift(1)} aria-label="الشهر الجاي">
              <ChevronLeft size={18} />
            </button>
          </div>

          <div className="fw-cal__wk" aria-hidden="true">
            {WEEK_LETTERS.map(l => (
              <span key={l}>{l}</span>
            ))}
          </div>

          <div className="fw-cal__grid">
            {weeks.map((week, wi) => (
              <div className="fw-cal__row" key={wi}>
                {week.map(cell => (
                  <button
                    key={cell.date}
                    type="button"
                    className={cn(
                      'fw-cal__day',
                      !cell.inMonth && 'is-out',
                      cell.isToday && 'is-today',
                      cell.date === selected && 'is-sel'
                    )}
                    onClick={() => setSelected(cell.date)}
                    aria-label={`${cell.day} ${monthLabel(cursor.y, cursor.m)}`}
                    aria-pressed={cell.date === selected}
                  >
                    <span className="fw-num">{cell.day}</span>
                    {busy.has(cell.date) && <span className="fw-cal__dot" />}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </Glass>
      )}

      {view !== 'agenda' && (
        <div className="fw-sec">
          <span className="fw-sec__t">{selectedLabel}</span>
          <button type="button" className="fw-sec__l" onClick={() => setSelected(ymd(today))}>
            النهاردة
          </button>
        </div>
      )}

      {view === 'agenda' ? null : day.events.length === 0 && day.tasks.length === 0 ? (
        <Card>
          <Empty
            icon={<Icon.today size={22} />}
            title="اليوم فاضي"
            sub="مفيش مواعيد ولا مهام على اليوم ده."
            action={
              <Btn kind="primary" onClick={() => setSheetOpen(true)}>
                ضيف موعد
              </Btn>
            }
          />
        </Card>
      ) : (
        <Card className="fw-card fw-cal__list">
          {day.events.map(o => (
            <SwipeRow
              key={o.key}
              label="اسحب أكتر للحذف"
              onDelete={() => {
                const removed: CalEvent = { ...o.event }
                void removeEvent(o.event.id).then(() =>
                  push('اتحذف الموعد', {
                    label: 'تراجع',
                    run: () => {
                      void saveEvent(removed)
                    }
                  })
                )
              }}
            >
              <div className="fw-cal__item">
                <span className="fw-cal__h fw-num">{wallClock(o.startAt, o.event.tz)}</span>
                <span className={`fw-cal__bar is-${colorOf(o.event)}`} />
                <span className="fw-cal__tx">
                  <span className="fw-cal__tt">{o.event.title}</span>
                  <span className="fw-cal__mm">
                    لحد {wallClock(o.endAt, o.event.tz)}
                    {o.event.recurrence ? ' · متكرر' : ''}
                    {o.event.tz ? ` · ${o.event.tz.split('/')[1]?.replace('_', ' ')}` : ''}
                  </span>
                </span>
                {clashes.has(o.event.id) && <span className="fw-cal__clash">تعارض</span>}
              </div>
            </SwipeRow>
          ))}
          {day.tasks.map(t => (
            <div className="fw-cal__item" key={t.id}>
              <span className="fw-cal__h fw-num">{t.startAt ? clock(t.startAt) : '—'}</span>
              <span className="fw-cal__bar" />
              <span className="fw-cal__tx">
                <span className="fw-cal__tt">{t.title}</span>
                <span className="fw-cal__mm">مهمة</span>
              </span>
              {t.status === 'done' && <span className="fw-cal__state">خلصت</span>}
            </div>
          ))}
        </Card>
      )}

      <EventSheet
        open={sheetOpen}
        date={seed?.date ?? selected}
        initial={seed ?? undefined}
        events={events}
        calendars={calendars}
        onClose={() => {
          setSheetOpen(false)
          setSeed(null)
        }}
        onSave={async draft => {
          const startAt = zonedToInstant(selected, draft.from, draft.tz || undefined)
          const endAt = zonedToInstant(selected, draft.to, draft.tz || undefined)
          await saveEvent({
            title: draft.title,
            startAt,
            endAt,
            calendarId: draft.calendarId,
            recurrence: draft.recurrence,
            tz: draft.tz || undefined
          })
          setSheetOpen(false)
          setSeed(null)
        }}
      />
    </div>
  )
}

function EventSheet({
  open,
  date,
  initial,
  events,
  calendars,
  onClose,
  onSave
}: {
  open: boolean
  date: string
  initial?: { date: string; from: string; to: string }
  events: CalEvent[]
  calendars: CalColor[]
  onClose: () => void
  onSave: (draft: {
    title: string
    from: string
    to: string
    calendarId: string
    recurrence?: Recurrence
    tz: string
  }) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [from, setFrom] = useState(initial?.from ?? '10:00')
  const [to, setTo] = useState(initial?.to ?? '11:00')
  const [calendarId, setCalendarId] = useState(calendars[0]?.id ?? '')
  const [freq, setFreq] = useState<Recurrence['freq'] | 'none'>('none')
  const [tz, setTz] = useState('')
  const [saving, setSaving] = useState(false)

  // a slot drawn on the grid fills the times, so the sheet opens ready to type a name
  useEffect(() => {
    if (!open || !initial) return
    setFrom(initial.from)
    setTo(initial.to)
  }, [open, initial])

  const clash = useMemo(() => {
    if (!from || !to || to <= from) return []
    return findConflicts(events, {
      startAt: zonedToInstant(date, from, tz || undefined),
      endAt: zonedToInstant(date, to, tz || undefined)
    })
  }, [events, date, from, to, tz])

  const save = async () => {
    if (!title.trim() || saving) return
    setSaving(true)
    try {
      await onSave({
        title: title.trim(),
        from,
        to,
        calendarId: calendarId || calendars[0]?.id || '',
        recurrence: freq === 'none' ? undefined : { freq, interval: 1 },
        tz
      })
      setTitle('')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="موعد جديد">
      <p className="fw-meta" style={{ marginBottom: 'var(--fw-s3)' }}>
        {longDate(date)}
      </p>
      <input
        className="fw-input"
        value={title}
        onChange={e => setTitle(e.target.value)}
        placeholder="اسم الموعد"
        aria-label="اسم الموعد"
        autoFocus
      />
      <div className="fw-cal__times">
        <div className="fw-editor__row">
          <span className="fw-editor__k">من</span>
          <TimeField value={from} onChange={setFrom} label="من" />
        </div>
        <div className="fw-editor__row">
          <span className="fw-editor__k">إلى</span>
          <TimeField value={to} onChange={setTo} label="إلى" />
        </div>
      </div>

      {calendars.length > 1 && (
        <div className="fw-editor__row">
          <span className="fw-editor__k">التقويم</span>
          <div className="fw-chips">
            {calendars.map(c => (
              <Chip key={c.id} tone={calendarId === c.id ? 'gold' : 'plain'} onClick={() => setCalendarId(c.id)}>
                {c.name}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <div className="fw-editor__row">
        <span className="fw-editor__k">تكرار</span>
        <div className="fw-chips">
          <Chip tone={freq === 'none' ? 'gold' : 'plain'} onClick={() => setFreq('none')}>
            مرة واحدة
          </Chip>
          {(['daily', 'weekly', 'monthly'] as const).map(f => (
            <Chip key={f} tone={freq === f ? 'gold' : 'plain'} onClick={() => setFreq(f)}>
              {RECURRENCE_LABEL[f]}
            </Chip>
          ))}
        </div>
      </div>

      <div className="fw-editor__row">
        <span className="fw-editor__k">التوقيت</span>
        <div className="fw-chips">
          {ZONE_CHOICES.map(z => (
            <Chip key={z.tz || 'device'} tone={tz === z.tz ? 'gold' : 'plain'} onClick={() => setTz(z.tz)}>
              {z.label}
            </Chip>
          ))}
        </div>
      </div>
      {tz && (
        <p className="fw-hint">
          الموعد محفوظ بتوقيت {ZONE_CHOICES.find(z => z.tz === tz)?.label}، وبيظهر هنا بالساعة {wallClock(zonedToInstant(date, from, tz), tz)}.
        </p>
      )}

      {clash.length > 0 && (
        <p className="fw-cal__warn" role="status">
          بيتعارض مع: {clash.map(c => `${c.title} (${clock(c.startAt)})`).join('، ')}. تقدر تحفظه برضه.
        </p>
      )}
      <div className="fw-inline" style={{ marginTop: 'var(--fw-s4)' }}>
        <Btn kind="primary" onClick={() => void save()} disabled={!title.trim() || saving}>
          حفظ الموعد
        </Btn>
        <Btn kind="plain" onClick={onClose}>
          إلغاء
        </Btn>
      </div>
    </Sheet>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Icon } from '../../design/icons'
import { Btn, Card, Chip, Empty, Glass, IconBtn, ScreenHead, Sheet, cn } from '../../design/primitives'
import { SwipeRow } from '../../design/swipe'
import { TimeField } from '../../design/TimeField'
import { DateField } from '../../design/DateField'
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
  localDay,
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
  const today = new Date()

  const [cursor, setCursor] = useState(() => ({
    y: today.getFullYear(),
    m: today.getMonth()
  }))
  const [selected, setSelected] = useState(() => ymd(today))
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<CalEvent | null>(null)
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

  const clashRange = useMemo(() => {
    const agendaEnd = shiftDate(ymd(today), 29)
    return {
      from: range.from < ymd(today) ? range.from : ymd(today),
      to: range.to > agendaEnd ? range.to : agendaEnd
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to, ymd(today)])
  const clashes = useMemo(
    () => conflictIds(events, clashRange.from, clashRange.to),
    [events, clashRange]
  )
  const upcoming = useMemo(
    () => (view === 'agenda' ? buildAgenda(events, tasks ?? [], ymd(today)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, events, tasks, ymd(today)]
  )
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
                void saveSettings({ hiddenCalendars: [...hidden] })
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
            onOpen={o => {
              setSelected(localDay(o.startAt) ?? selected)
              setEditing(o.event)
              setSheetOpen(true)
            }}
            onCreate={(date, from, to) => {
              setSeed({ date, from, to })
              setSheetOpen(true)
            }}
            onMove={(occ, date, from) => {
              // dragging one occurrence of a series shifts the whole series by
              // the same amount; it does not re-anchor it on that occurrence
              const target = zonedToInstant(date, from, occ.event.tz || undefined)
              const delta = new Date(target).getTime() - new Date(occ.startAt).getTime()
              if (delta === 0) return
              void saveEvent({
                ...occ.event,
                startAt: new Date(new Date(occ.event.startAt).getTime() + delta).toISOString(),
                endAt: new Date(new Date(occ.event.endAt).getTime() + delta).toISOString()
              })
            }}
            onResize={(occ, to) => {
              const day = localDay(occ.startAt) ?? selected
              const newEnd = zonedToInstant(day, to, occ.event.tz || undefined)
              const duration = new Date(newEnd).getTime() - new Date(occ.startAt).getTime()
              if (duration <= 0) return
              void saveEvent({
                ...occ.event,
                endAt: new Date(new Date(occ.event.startAt).getTime() + duration).toISOString()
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
                    <button
                      type="button"
                      className="fw-cal__item"
                      key={o.key}
                      onClick={() => {
                        setEditing(o.event)
                        setSheetOpen(true)
                      }}
                    >
                      <span className="fw-cal__h fw-num">{wallClock(o.startAt, o.event.tz)}</span>
                      <span className={`fw-cal__bar is-${colorOf(o.event)}`} />
                      <span className="fw-cal__tx">
                        <span className="fw-cal__tt">{o.event.title}</span>
                        <span className="fw-cal__mm">لحد {wallClock(o.endAt, o.event.tz)}</span>
                      </span>
                      {clashes.has(o.event.id) && <span className="fw-cal__clash">تعارض</span>}
                    </button>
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
                    onClick={() => {
                      setSelected(cell.date)
                      if (!cell.inMonth) {
                        const d = new Date(`${cell.date}T12:00:00`)
                        setCursor({ y: d.getFullYear(), m: d.getMonth() })
                      }
                    }}
                    aria-label={`${cell.day} ${monthLabel(
                      Number(cell.date.slice(0, 4)),
                      Number(cell.date.slice(5, 7)) - 1
                    )}`}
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
                  push(o.event.recurrence ? 'اتحذفت سلسلة الموعد كلها' : 'اتحذف الموعد', {
                    label: 'تراجع',
                    run: () => {
                      void saveEvent(removed)
                    }
                  })
                )
              }}
            >
              <button
                type="button"
                className="fw-cal__item"
                onClick={() => {
                  setEditing(o.event)
                  setSheetOpen(true)
                }}
              >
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
              </button>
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
        date={editing ? (localDay(editing.startAt) ?? selected) : (seed?.date ?? selected)}
        initial={seed ?? undefined}
        editing={editing ?? undefined}
        events={events}
        calendars={calendars}
        defaultCalendarId={
          calendars.find(c => !(settings?.hiddenCalendars ?? []).includes(c.id))?.id ?? calendars[0]?.id ?? ''
        }
        onClose={() => {
          setSheetOpen(false)
          setSeed(null)
          setEditing(null)
        }}
        onSave={async draft => {
          // the day the sheet was opened for — a slot drawn on Thursday saves
          // on Thursday, not on whichever day happens to be selected
          const startAt = zonedToInstant(draft.date, draft.from, draft.tz || undefined)
          const endAt = zonedToInstant(draft.date, draft.to, draft.tz || undefined)
          await saveEvent({
            id: editing?.id,
            title: draft.title,
            startAt,
            endAt,
            calendarId: draft.calendarId,
            recurrence: draft.recurrence,
            tz: draft.tz || undefined
          })
          setSheetOpen(false)
          setSeed(null)
          setEditing(null)
        }}
        onDelete={
          editing
            ? async () => {
                const removed = { ...editing }
                await removeEvent(editing.id)
                setSheetOpen(false)
                setEditing(null)
                push(removed.recurrence ? 'اتحذفت سلسلة الموعد كلها' : 'اتحذف الموعد', {
                  label: 'تراجع',
                  run: () => void saveEvent(removed)
                })
              }
            : undefined
        }
      />
    </div>
  )
}

function EventSheet({
  open,
  date,
  initial,
  editing,
  events,
  calendars,
  defaultCalendarId,
  onClose,
  onSave,
  onDelete
}: {
  open: boolean
  date: string
  initial?: { date: string; from: string; to: string }
  editing?: CalEvent
  events: CalEvent[]
  calendars: CalColor[]
  defaultCalendarId: string
  onClose: () => void
  onSave: (draft: {
    title: string
    date: string
    from: string
    to: string
    calendarId: string
    recurrence?: Recurrence
    tz: string
  }) => Promise<void>
  onDelete?: () => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [day, setDay] = useState(date)
  const [from, setFrom] = useState('10:00')
  const [to, setTo] = useState('11:00')
  const [calendarId, setCalendarId] = useState(defaultCalendarId)
  const [freq, setFreq] = useState<Recurrence['freq'] | 'none'>('none')
  const [interval, setIntervalN] = useState(1)
  const [until, setUntil] = useState('')
  const [tz, setTz] = useState('')
  const [saving, setSaving] = useState(false)

  const hhmm = (iso: string, zone?: string) => {
    const d = new Date(iso)
    if (zone) {
      try {
        const parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: zone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).formatToParts(d)
        const h = parts.find(x => x.type === 'hour')?.value ?? '10'
        const m = parts.find(x => x.type === 'minute')?.value ?? '00'
        return `${String(Number(h) % 24).padStart(2, '0')}:${m}`
      } catch {
        /* fall through to the device clock */
      }
    }
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  // every open starts clean: a new event never inherits the last one's
  // recurrence, zone or calendar, and an edit starts from the event itself
  const [wasOpen, setWasOpen] = useState(false)
  useEffect(() => {
    if (open && !wasOpen) {
      if (editing) {
        setTitle(editing.title)
        setDay(localDay(editing.startAt) ?? date)
        setFrom(hhmm(editing.startAt, editing.tz))
        setTo(hhmm(editing.endAt, editing.tz))
        setCalendarId(editing.calendarId || defaultCalendarId)
        setFreq(editing.recurrence?.freq ?? 'none')
        setIntervalN(editing.recurrence?.interval ?? 1)
        setUntil(editing.recurrence?.until?.slice(0, 10) ?? '')
        setTz(editing.tz ?? '')
      } else {
        setTitle('')
        setDay(initial?.date ?? date)
        setFrom(initial?.from ?? '10:00')
        setTo(initial?.to ?? '11:00')
        setCalendarId(defaultCalendarId)
        setFreq('none')
        setIntervalN(1)
        setUntil('')
        setTz('')
      }
    }
    setWasOpen(open)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, wasOpen])

  const badRange = !from || !to || to <= from

  const clash = useMemo(() => {
    if (badRange) return []
    return findConflicts(
      events,
      {
        startAt: zonedToInstant(day, from, tz || undefined),
        endAt: zonedToInstant(day, to, tz || undefined)
      },
      editing?.id
    )
  }, [events, day, from, to, tz, badRange, editing?.id])

  const save = async () => {
    if (!title.trim() || saving || badRange) return
    setSaving(true)
    try {
      await onSave({
        title: title.trim(),
        date: day,
        from,
        to,
        calendarId: calendarId || defaultCalendarId,
        recurrence:
          freq === 'none'
            ? undefined
            : { freq, interval: Math.max(1, interval), ...(until ? { until } : {}) },
        tz
      })
      setTitle('')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={editing ? 'تعديل الموعد' : 'موعد جديد'}>
      <p className="fw-meta" style={{ marginBottom: 'var(--fw-s3)' }}>
        {longDate(day)}
        {editing?.recurrence ? ' · ده موعد متكرر، والتعديل بيغيّر السلسلة كلها' : ''}
      </p>
      <input
        className="fw-input"
        value={title}
        onChange={e => setTitle(e.target.value)}
        placeholder="اسم الموعد"
        aria-label="اسم الموعد"
        autoFocus
      />
      <div className="fw-editor__row">
        <span className="fw-editor__k">اليوم</span>
        <DateField value={day} onChange={setDay} label="يوم الموعد" />
      </div>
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
      {badRange && (
        <p className="fw-cal__warn" role="status">
          وقت النهاية لازم يكون بعد وقت البداية.
        </p>
      )}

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
      {freq !== 'none' && (
        <div className="fw-editor__line">
          <span className="fw-meta">كل</span>
          <input
            type="number"
            min={1}
            max={30}
            className="fw-input fw-input--sm"
            value={interval}
            aria-label="فاصل التكرار"
            onChange={e => setIntervalN(Math.min(30, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
          />
          <span className="fw-meta">{freq === 'daily' ? 'يوم' : freq === 'weekly' ? 'أسبوع' : 'شهر'}</span>
          {until ? (
            <>
              <DateField value={until} onChange={setUntil} label="نهاية التكرار" />
              <button
                type="button"
                className="fw-editor__clear"
                aria-label="شيل نهاية التكرار"
                onClick={() => setUntil('')}
              >
                <Icon.close size={15} />
              </button>
            </>
          ) : (
            <Chip onClick={() => setUntil(day)}>لحد تاريخ</Chip>
          )}
        </div>
      )}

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
          الموعد محفوظ بتوقيت {ZONE_CHOICES.find(z => z.tz === tz)?.label}، وبيظهر هنا بالساعة {wallClock(zonedToInstant(day, from, tz), tz)}.
        </p>
      )}

      {clash.length > 0 && (
        <p className="fw-cal__warn" role="status">
          بيتعارض مع: {clash.map(c => `${c.title} (${clock(c.startAt)})`).join('، ')}. تقدر تحفظه برضه.
        </p>
      )}
      <div className="fw-inline" style={{ marginTop: 'var(--fw-s4)' }}>
        <Btn kind="primary" onClick={() => void save()} disabled={!title.trim() || saving || badRange}>
          {editing ? 'احفظ التعديل' : 'حفظ الموعد'}
        </Btn>
        {editing && onDelete && (
          <Btn kind="plain" onClick={() => void onDelete()}>
            <Icon.trash size={15} />
            احذف
          </Btn>
        )}
        <Btn kind="plain" onClick={onClose}>
          إلغاء
        </Btn>
      </div>
    </Sheet>
  )
}

import { useRef, useState } from 'react'
import { ymd, type CalEvent, type Task } from '../core'

const HOUR_START = 6
const HOUR_END = 23
const ROW = 54
const SLOT_MIN = 15

type Item = { kind: 'task' | 'event'; id: string; title: string; start: number; end: number }

const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes()

const at = (dayKey: string, minutes: number) => {
  const d = new Date(dayKey + 'T00:00:00')
  d.setMinutes(minutes, 0, 0)
  return d
}

export function TimeGrid({
  days, events, tasks, lang, onOpenTask, onCreate, onMoveTask, onMoveEvent, minCol = 0,
}: {
  days: Date[]
  minCol?: number
  events: CalEvent[]
  tasks: Task[]
  lang: 'ar' | 'en'
  onOpenTask: (id: string) => void
  onCreate: (dayKey: string, hour: number) => void
  onMoveTask: (id: string, start: number) => void
  onMoveEvent: (id: string, start: number) => void
}) {
  const [drag, setDrag] = useState<{ kind: 'task' | 'event'; id: string; deltaMin: number } | null>(null)
  const startY = useRef(0)

  const itemsFor = (dayKey: string): Item[] => {
    const evs = events
      .filter(e => ymd(new Date(e.startAt)) === dayKey)
      .map(e => ({ kind: 'event' as const, id: e.id, title: e.title, start: minutesOf(new Date(e.startAt)), end: minutesOf(new Date(e.endAt)) }))
    const ts = tasks
      .filter(x => x.dueAt && x.status !== 'archived' && ymd(new Date(x.dueAt)) === dayKey)
      .map(x => ({
        kind: 'task' as const,
        id: x.id,
        title: x.title,
        start: minutesOf(new Date(x.dueAt as string)),
        end: minutesOf(new Date(x.dueAt as string)) + Math.max(15, x.estimateMin ?? 30),
      }))
    return [...evs, ...ts]
  }

  const beginDrag = (e: React.PointerEvent, item: Item) => {
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    startY.current = e.clientY
    setDrag({ kind: item.kind, id: item.id, deltaMin: 0 })
  }

  const moveDrag = (e: React.PointerEvent) => {
    if (!drag) return
    const raw = ((e.clientY - startY.current) / ROW) * 60
    const snapped = Math.round(raw / SLOT_MIN) * SLOT_MIN
    if (snapped !== drag.deltaMin) setDrag({ ...drag, deltaMin: snapped })
  }

  const endDrag = (item: Item, dayKey: string) => {
    if (!drag) return
    const next = Math.max(HOUR_START * 60, Math.min(HOUR_END * 60, item.start + drag.deltaMin))
    setDrag(null)
    if (next === item.start) return
    const startMs = at(dayKey, next).getTime()
    if (item.kind === 'task') onMoveTask(item.id, startMs)
    else onMoveEvent(item.id, startMs)
  }

  const hours = Array.from({ length: HOUR_END - HOUR_START + 1 }, (_, i) => HOUR_START + i)
  const height = hours.length * ROW
  const fmtHour = (h: number) => new Date(2020, 0, 1, h).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: 'numeric' })

  return (
    <div className="tg" style={{ gridTemplateColumns: `44px repeat(${days.length}, minmax(${minCol}px, 1fr))` }}>
      <div />
      {days.map(d => {
        const key = ymd(d)
        const isToday = key === ymd(new Date())
        return (
          <div key={'h' + key} className={'tg-day' + (isToday ? ' today' : '')}>
            <b>{d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { weekday: 'short' })}</b>
            <span>{d.getDate()}</span>
          </div>
        )
      })}

      <div className="tg-hours" style={{ height }}>
        {hours.map(h => (
          <div key={h} className="tg-hour" style={{ height: ROW }}>{fmtHour(h)}</div>
        ))}
      </div>

      {days.map(d => {
        const key = ymd(d)
        const items = itemsFor(key)
        return (
          <div key={key} className="tg-col" style={{ height }}>
            {hours.map(h => (
              <button key={h} className="tg-slot" style={{ height: ROW }} onClick={() => onCreate(key, h)} aria-label={`${h}`} />
            ))}
            {items.map(it => {
              const live = drag && drag.kind === it.kind && drag.id === it.id ? drag.deltaMin : 0
              const start = it.start + live
              const top = ((start - HOUR_START * 60) / 60) * ROW
              const h = Math.max(24, ((it.end - it.start) / 60) * ROW)
              return (
                <div
                  key={it.kind + it.id}
                  className={'tg-item ' + it.kind + (live ? ' dragging' : '')}
                  style={{ top, height: h }}
                  onPointerDown={e => beginDrag(e, it)}
                  onPointerMove={moveDrag}
                  onPointerUp={() => endDrag(it, key)}
                  onClick={() => { if (it.kind === 'task') onOpenTask(it.id) }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && it.kind === 'task') { e.preventDefault(); onOpenTask(it.id) } }}
                >
                  <b>{it.title}</b>
                  <span>{at(key, it.start).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: 'numeric', minute: '2-digit' })}</span>
                </div>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

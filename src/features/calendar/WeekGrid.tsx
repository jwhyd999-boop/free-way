/* ============================================================
   FREE WAY — the week as a real grid
   Hours run down the side and the seven days across. Dragging on
   empty space draws a new slot, dragging an event moves it, and
   dragging its bottom edge changes how long it lasts. Everything
   snaps to half hours, and the maths lives in selectors so it can
   be tested without a browser.
   ============================================================ */
import { useEffect, useRef, useState } from 'react'
import { cn } from '../../design/primitives'
import type { CalEvent } from '../../core'
import {
  GRID_END_HOUR,
  GRID_START_HOUR,
  HOUR_PX,
  columnFromX,
  clock,
  hhmmOf,
  layoutDay,
  localDay,
  minutesFromY,
  slotBox,
  type Occurrence
} from './selectors'

type Drag =
  | { kind: 'new'; date: string; from: number; to: number }
  | { kind: 'move'; occ: Occurrence; from: number; to: number; column: number; grab: number }
  | { kind: 'resize'; occ: Occurrence; from: number; to: number }

export default function WeekGrid({
  dates,
  occurrences,
  colorOf,
  onCreate,
  onMove,
  onResize,
  onOpen
}: {
  dates: string[]
  occurrences: Occurrence[]
  colorOf: (e: CalEvent) => string
  onCreate: (date: string, from: string, to: string) => void
  onMove: (occ: Occurrence, date: string, from: string) => void
  onResize: (occ: Occurrence, to: string) => void
  onOpen: (occ: Occurrence) => void
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const cols = useRef<HTMLDivElement | null>(null)
  const hours = Array.from({ length: GRID_END_HOUR - GRID_START_HOUR }, (_, i) => GRID_START_HOUR + i)

  const byDay = (date: string) => layoutDay(occurrences.filter(o => localDay(o.startAt) === date))

  // the pointer can leave the column it started on, so the drag listens on the window
  useEffect(() => {
    if (!drag) return

    const onPointerMove = (e: PointerEvent) => {
      const box = cols.current?.getBoundingClientRect()
      if (!box) return
      const at = minutesFromY(e.clientY - box.top)
      if (drag.kind === 'new') {
        setDrag({ ...drag, to: Math.max(drag.from + 30, at) })
        return
      }
      if (drag.kind === 'resize') {
        setDrag({ ...drag, to: Math.max(drag.from + 30, at) })
        return
      }
      const column = columnFromX(e.clientX - box.left, box.width, dates.length)
      setDrag({ ...drag, to: at - drag.grab, column })
    }

    const onPointerUp = () => {
      if (drag.kind === 'new') onCreate(drag.date, hhmmOf(drag.from), hhmmOf(drag.to))
      // a plain tap on an event opens it; it does not rewrite it in place
      if (drag.kind === 'move' && (drag.to !== drag.from || dates[drag.column] !== localDay(drag.occ.startAt)))
        onMove(drag.occ, dates[drag.column], hhmmOf(drag.to))
      if (drag.kind === 'resize') {
        const end = new Date(drag.occ.endAt)
        if (drag.to !== end.getHours() * 60 + end.getMinutes()) onResize(drag.occ, hhmmOf(drag.to))
      }
      setDrag(null)
    }
    // a cancelled pointer (the system took the gesture) commits nothing
    const onPointerCancel = () => setDrag(null)

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
    }
  }, [drag, dates, onCreate, onMove, onResize])

  const startNew = (e: React.PointerEvent<HTMLDivElement>, date: string) => {
    const box = e.currentTarget.getBoundingClientRect()
    const at = minutesFromY(e.clientY - box.top)
    setDrag({ kind: 'new', date, from: at, to: at + 60 })
  }

  const startMove = (e: React.PointerEvent<HTMLButtonElement>, occ: Occurrence) => {
    e.stopPropagation()
    const box = cols.current?.getBoundingClientRect()
    const fallback = new Date(occ.startAt)
    const at = box ? minutesFromY(e.clientY - box.top) : fallback.getHours() * 60 + fallback.getMinutes()
    const column = Math.max(0, dates.indexOf(localDay(occ.startAt) ?? ''))
    const startMin = fallback.getHours() * 60 + fallback.getMinutes()
    // keep the grab point inside the event, so it does not jump to the pointer
    setDrag({ kind: 'move', occ, from: startMin, to: startMin, column, grab: at - startMin })
  }

  const startResize = (e: React.PointerEvent<HTMLButtonElement>, occ: Occurrence) => {
    e.stopPropagation()
    const start = new Date(occ.startAt)
    const end = new Date(occ.endAt)
    setDrag({
      kind: 'resize',
      occ,
      from: start.getHours() * 60 + start.getMinutes(),
      to: end.getHours() * 60 + end.getMinutes()
    })
  }

  return (
    <div className="fw-wk" style={{ height: (GRID_END_HOUR - GRID_START_HOUR) * HOUR_PX }}>
      <div className="fw-wk__hours" aria-hidden="true">
        {hours.map(h => (
          <span key={h} className="fw-wk__h fw-num" style={{ height: HOUR_PX }}>
            {h}:00
          </span>
        ))}
      </div>

      <div className="fw-wk__cols" ref={cols}>
        {dates.map(date => (
          <div
            key={date}
            className="fw-wk__col"
            data-date={date}
            aria-label={`عمود ${Number(date.slice(8, 10))}`}
            onPointerDown={e => startNew(e, date)}
          >
            {hours.map(h => (
              <div key={h} className="fw-wk__cell" style={{ height: HOUR_PX }} />
            ))}

            {drag?.kind === 'new' && drag.date === date && (
              <div
                className="fw-wk__ghost"
                style={{ top: ((drag.from - GRID_START_HOUR * 60) / 60) * HOUR_PX, height: ((drag.to - drag.from) / 60) * HOUR_PX }}
              />
            )}

            {byDay(date).map(({ occ, lane, lanes }) => {
              const box = slotBox(occ.startAt, occ.endAt)
              const moving = drag?.kind === 'move' && drag.occ.key === occ.key
              return (
                <div
                  key={occ.key}
                  className={cn('fw-wk__ev', `is-${colorOf(occ.event)}`, moving && 'is-dragging')}
                  style={{
                    top: box.top,
                    height: box.height,
                    insetInlineStart: `${(lane / lanes) * 100}%`,
                    insetInlineEnd: `${((lanes - lane - 1) / lanes) * 100}%`,
                    ...(moving ? { transform: `translateY(${((drag.to - drag.from) / 60) * HOUR_PX}px)` } : {})
                  }}
                >
                  <button type="button" className="fw-wk__body" onClick={() => onOpen(occ)} onPointerDown={e => startMove(e, occ)}>
                    <span className="fw-wk__t">{occ.event.title}</span>
                    {box.height >= 40 && <span className="fw-wk__m fw-num">{clock(occ.startAt)}</span>}
                  </button>
                  <button
                    type="button"
                    className="fw-wk__grip"
                    aria-label={`اطوّل ${occ.event.title}`}
                    onPointerDown={e => startResize(e, occ)}
                  />
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

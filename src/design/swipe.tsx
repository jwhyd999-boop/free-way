/* ============================================================
   FREE WAY — swipe to delete
   A row is removed by dragging it aside, not by a permanent × on
   every line: a delete that sits in the open is a delete that
   happens by accident. Works with a finger and with a mouse.
   ============================================================ */
import { useRef, useState, type ReactNode } from 'react'

export function SwipeRow({
  children,
  onDelete,
  label
}: {
  children: ReactNode
  onDelete: () => void
  /** what the red panel says while the row is being dragged */
  label?: string
}) {
  const [dx, setDx] = useState(0)
  const [armed, setArmed] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const moved = useRef(false)
  const THRESHOLD = 84

  const reset = () => {
    setDx(0)
    setArmed(false)
    start.current = null
    moved.current = false
  }

  const down = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY }
    moved.current = false
  }

  const move = (e: React.PointerEvent) => {
    if (!start.current) return
    const x = e.clientX - start.current.x
    const y = e.clientY - start.current.y
    // a vertical scroll is not a swipe
    if (!moved.current && Math.abs(y) > Math.abs(x) + 4) {
      start.current = null
      return
    }
    if (Math.abs(x) > 6) moved.current = true
    setDx(x)
    setArmed(Math.abs(x) > THRESHOLD)
  }

  const up = () => {
    if (armed) {
      onDelete()
      reset()
      return
    }
    reset()
  }

  return (
    <div className="fw-swipe">
      <div className={`fw-swipe__bg${armed ? ' is-armed' : ''}`} aria-hidden="true">
        {label ?? 'احذف'}
      </div>
      <div
        className="fw-swipe__row"
        style={{
          transform: `translateX(${dx}px)`,
          transition: start.current ? 'none' : 'transform var(--fw-dur-3) var(--fw-ease)'
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={reset}
        onPointerLeave={start.current ? up : undefined}
      >
        {children}
      </div>
    </div>
  )
}

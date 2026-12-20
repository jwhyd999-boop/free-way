/* ============================================================
   FREE WAY — primitives (React)
   Thin, typed wrappers over the design layer. No screen file
   writes a class that is not produced here or in a feature's
   own module stylesheet.
   ============================================================ */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export const cn = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ')

/* ---------- surfaces ---------- */
export function Card({
  children,
  hero,
  className,
  style,
  onClick
}: {
  children: ReactNode
  hero?: boolean
  className?: string
  style?: CSSProperties
  onClick?: () => void
}) {
  return (
    <div className={cn('fw-card', hero && 'fw-card--hero', className)} style={style} onClick={onClick}>
      {children}
    </div>
  )
}

export function Glass({
  children,
  className,
  style
}: {
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  return (
    <div className={cn('fw-glass', className)} style={style}>
      {children}
    </div>
  )
}

/* ---------- buttons ---------- */
type BtnKind = 'primary' | 'ghost' | 'plain'

export function Btn({
  children,
  kind = 'ghost',
  onClick,
  disabled,
  type = 'button',
  className,
  ariaLabel
}: {
  children: ReactNode
  kind?: BtnKind
  onClick?: () => void
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
  ariaLabel?: string
}) {
  return (
    <button
      type={type}
      className={cn('fw-btn', `fw-btn--${kind}`, className)}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
    >
      {children}
    </button>
  )
}

export function IconBtn({
  children,
  onClick,
  label
}: {
  children: ReactNode
  onClick?: () => void
  label: string
}) {
  return (
    <button type="button" className="fw-iconbtn" onClick={onClick} aria-label={label}>
      {children}
    </button>
  )
}

export function Chip({
  children,
  tone = 'plain',
  onClick
}: {
  children: ReactNode
  tone?: 'plain' | 'gold' | 'red' | 'green'
  onClick?: () => void
}) {
  const cls = cn('fw-chip', tone !== 'plain' && `fw-chip--${tone}`)
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>
      {children}
    </button>
  ) : (
    <span className={cls}>{children}</span>
  )
}

/* ---------- stats ---------- */
export function Stat({ n, k, alert }: { n: ReactNode; k: string; alert?: boolean }) {
  return (
    <div className={cn('fw-stat', alert && 'fw-stat--alert')}>
      <span className="fw-stat__n fw-num">{n}</span>
      <span className="fw-stat__k">{k}</span>
    </div>
  )
}

export function Stats({ children }: { children: ReactNode }) {
  return <div className="fw-stats">{children}</div>
}

/* ---------- section head ---------- */
export function SectionHead({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="fw-sec">
      <span className="fw-sec__t">{title}</span>
      {action}
    </div>
  )
}

/* ---------- ring ---------- */
export function Ring({
  value,
  size = 44,
  width = 3.4,
  label
}: {
  value: number
  size?: number
  width?: number
  label?: string
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)))
  const r = (size - width) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="fw-ring" style={{ width: size, height: size }} role="img" aria-label={label ?? `${pct}%`}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fw-fill-2)" strokeWidth={width} />
        {pct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--fw-gold)"
            strokeWidth={width}
            strokeLinecap="round"
            strokeDasharray={`${(c * pct) / 100} ${c}`}
          />
        )}
      </svg>
      <span className="fw-ring__pct">{pct}%</span>
    </div>
  )
}

/* ---------- row ---------- */
export function Row({
  lead,
  title,
  meta,
  trail,
  onClick
}: {
  lead?: ReactNode
  title: ReactNode
  meta?: ReactNode
  trail?: ReactNode
  onClick?: () => void
}) {
  const content = (
    <>
      {lead}
      <div className="fw-row__tx">
        <div className="fw-row__tt">{title}</div>
        {meta && <div className="fw-row__tm">{meta}</div>}
      </div>
      {trail}
    </>
  )
  return onClick ? (
    <button type="button" className="fw-row" onClick={onClick} style={{ width: '100%', textAlign: 'start' }}>
      {content}
    </button>
  ) : (
    <div className="fw-row">{content}</div>
  )
}

/* ---------- empty ---------- */
export function Empty({
  icon,
  title,
  sub,
  action
}: {
  icon: ReactNode
  title: string
  sub?: string
  action?: ReactNode
}) {
  return (
    <div className="fw-empty">
      <span className="fw-empty__ic">{icon}</span>
      <span className="fw-empty__t">{title}</span>
      {sub && <span className="fw-empty__s">{sub}</span>}
      {action}
    </div>
  )
}

/* ---------- sheet ---------- */
export function Sheet({
  open,
  onClose,
  title,
  children
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
}) {
  const sheetRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    // move focus into the sheet (first field, else the sheet itself) and
    // hand it back on close, so keyboard and screen-reader users never
    // get stranded behind the scrim
    const sheet = sheetRef.current
    const first = sheet?.querySelector<HTMLElement>('input, select, textarea, button:not([disabled])')
    ;(first ?? sheet)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab' && sheet) {
        const focusables = [...sheet.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        if (focusables.length === 0) return
        const firstEl = focusables[0]
        const lastEl = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus() }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus() }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previouslyFocused?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <>
      <div className="fw-sheet-scrim" onClick={onClose} />
      <div ref={sheetRef} className="fw-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="fw-sheet__grip" />
        {title && <div className="fw-sheet__title">{title}</div>}
        {children}
      </div>
    </>,
    document.body
  )
}

/* ---------- screen head ---------- */
export function ScreenHead({
  brand,
  kicker,
  title,
  trail
}: {
  brand?: ReactNode
  kicker?: string
  title: string
  trail?: ReactNode
}) {
  return (
    <div className="fw-head">
      <div className="fw-inline">
        {brand && <span className="fw-head__brand">{brand}</span>}
        <div>
          {kicker && <div className="fw-head__k">{kicker}</div>}
          <div className="fw-head__t">{title}</div>
        </div>
      </div>
      {trail}
    </div>
  )
}

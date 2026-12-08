import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { EASE, fadeVariants, listItem, listParent, popVariants, sheetVariants } from './motion'
import { label } from './i18n'
import { useApp } from './store'
import { FwIcon } from './icons'
import { taskIsOverdue } from './engine'
import type { Task, Priority, Status } from './core'

export const useT = () => {
  const lang = useApp(s => s.settings.lang)
  return (k: string) => label(k, lang)
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet"
          variants={fadeVariants} initial="initial" animate="animate" exit="exit"
          onClick={e => { if (e.target === e.currentTarget) onClose() }}
        >
          <motion.div
            className="sheet-inner"
            role="dialog"
            aria-modal="true"
            variants={sheetVariants} initial="initial" animate="animate" exit="exit"
            drag="y"
            dragDirectionLock
            dragElastic={{ top: 0, bottom: .28 }}
            dragConstraints={{ top: 0, bottom: 0 }}
            onDragEnd={(_e, info) => { if (info.offset.y > 96 || info.velocity.y > 720) onClose() }}
          >
            <div className="grip" />
            {title && <h2>{title}</h2>}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}

export function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal"
          variants={fadeVariants} initial="initial" animate="animate" exit="exit"
          onClick={e => { if (e.target === e.currentTarget) onClose() }}
        >
          <motion.div className="modal-inner" variants={popVariants} initial="initial" animate="animate" exit="exit">
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}

/** destructive confirmation: real popup, animated in */
export function Confirm({ open, title, body, confirmLabel, cancelLabel, onConfirm, onClose }:
  { open: boolean; title: string; body?: string; confirmLabel: string; cancelLabel: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose}>
      <h3 style={{ fontSize: 'var(--fs-17)', fontWeight: 'var(--fw-9)', marginBottom: 'var(--sp-1)' }}>{title}</h3>
      {body && <p className="muted" style={{ fontSize: 'var(--fs-13)', marginBottom: 'var(--sp-3)' }}>{body}</p>}
      <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-4)' }}>
        <button className="btn" style={{ flex: 1 }} onClick={onClose}>{cancelLabel}</button>
        <button className="btn danger" style={{ flex: 1 }} onClick={() => { onConfirm(); onClose() }}>{confirmLabel}</button>
      </div>
    </Modal>
  )
}

/** staggered list wrapper: children animate in one after another */
export function Stagger({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={listParent} initial="initial" animate="animate">
      {children}
    </motion.div>
  )
}

export function StaggerItem({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <motion.div className={className} variants={listItem} onClick={onClick} whileTap={onClick ? { scale: .985 } : undefined}>
      {children}
    </motion.div>
  )
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className={'toggle' + (on ? ' on' : '')} onClick={() => onChange(!on)} role="switch" aria-checked={on}>
      <i />
    </button>
  )
}

export function Ring({ value, size = 86, stroke = 9, color = 'var(--accent)' }: { value: number; size?: number; stroke?: number; color?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className="fw-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--surface-2)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={c} strokeDashoffset={c - (c * v) / 100} strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset .5s var(--ease)' }} />
      </svg>
      <div className="val">{Math.round(v)}%</div>
    </div>
  )
}

export const PRIO_COLOR: Record<Priority, string> = { critical: '#E2543B', high: '#F2A03C', medium: '#7C6CF0', low: '#9AA0A6' }
export const PRIO_PILL: Record<Priority, string> = { critical: 'pink', high: 'butter', medium: 'lilac', low: 'sky' }
export const STATUS_PILL: Record<Status, string> = { inbox: 'sky', todo: 'lilac', doing: 'butter', waiting: 'pink', done: 'mint', archived: '' }

export function fmtDate(iso: string | undefined, lang: 'ar' | 'en') {
  if (!iso) return ''
  const d = new Date(iso)
  const now = new Date()
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1)
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1)
  const time = d.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: 'numeric', minute: '2-digit' })
  if (same(d, now)) return (lang === 'ar' ? 'النهاردة ' : 'Today ') + time
  if (same(d, tomorrow)) return (lang === 'ar' ? 'بكرة ' : 'Tomorrow ') + time
  if (same(d, yesterday)) return (lang === 'ar' ? 'امبارح ' : 'Yesterday ') + time
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { day: 'numeric', month: 'short' }) + ' · ' + time
}

export function TaskRow({ task, onOpen, hot, conflict }: { task: Task; onOpen: (id: string) => void; hot?: boolean; conflict?: boolean }) {
  const { toggleDone } = useApp()
  const lang = useApp(s => s.settings.lang)
  const t = useT()
  const done = task.status === 'done'
  const overdue = !done && taskIsOverdue(task)
  const subDone = task.subtasks.filter(s => s.done).length
  return (
    <motion.div
      layout
      layoutId={'task-' + task.id}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: .98 }}
      transition={{ duration: .22, ease: EASE }}
      whileTap={{ scale: .992 }}
      className={'task' + (done ? ' done' : '') + (hot ? ' hot' : '')}
    >
      <button className={'check' + (done ? ' on' : '')} aria-label={t('done')} onClick={() => toggleDone(task.id)}>
        {done && <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5" /></svg>}
      </button>
      <div className="body" onClick={() => onOpen(task.id)} role="button" tabIndex={0}
        onKeyDown={e => { if (e.key === 'Enter') onOpen(task.id) }}>
        <div className="title">{task.title}</div>
        <div className="meta">
          {task.dueAt && <span className={'pill ' + (overdue ? 'pink' : '')}>{fmtDate(task.dueAt, lang)}</span>}
          {task.estimateMin ? <span className="pill">{task.estimateMin} {t('minutes')}</span> : null}
          {task.subtasks.length > 0 && <span className="pill">{subDone}/{task.subtasks.length}</span>}
          <span className={'pill ' + PRIO_PILL[task.priority]}>{t(task.priority)}</span>
          {conflict && <span className="pill pink"><FwIcon name="bolt" size={12} /> {t('conflict')}</span>}
          {task.tags.map(tag => <span key={tag} className="pill">#{tag}</span>)}
        </div>
      </div>
      <span className="prio" style={{ background: PRIO_COLOR[task.priority] }} />
    </motion.div>
  )
}

export function Field({ label: lb, children }: { label: string; children: ReactNode }) {
  return <div className="field"><label>{lb}</label>{children}</div>
}

export function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value)
  const ref = useRef<number | null>(null)
  useEffect(() => {
    if (ref.current) window.clearTimeout(ref.current)
    ref.current = window.setTimeout(() => setV(value), ms)
    return () => { if (ref.current) window.clearTimeout(ref.current) }
  }, [value, ms])
  return v
}

export function EmptyState({ icon, title, hint, action, onAction }: {
  icon: string
  title: string
  hint?: string
  action?: string
  onAction?: () => void
}) {
  return (
    <div className="empty-state">
      <span className="empty-ic" aria-hidden="true"><FwIcon name={icon} size={26} /></span>
      <b>{title}</b>
      {hint && <p>{hint}</p>}
      {action && onAction && <button className="btn primary" onClick={onAction}>{action}</button>}
    </div>
  )
}

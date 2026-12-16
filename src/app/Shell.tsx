import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { Columns3, ListChecks, NotebookPen, Plus, Sun, Wallet } from 'lucide-react'
import { Btn, Chip, Sheet, cn } from '../design/primitives'
import { createTask } from '../data/repo'
import { useUi } from './ui'
import './shell.css'

type Tab = { to: string; label: string; icon: typeof Sun }

const TABS: Tab[] = [
  { to: '/today', label: 'النهاردة', icon: Sun },
  { to: '/tasks', label: 'المهام', icon: ListChecks },
  { to: '/money', label: 'فلوس', icon: Wallet },
  { to: '/boards', label: 'البورد', icon: Columns3 },
  { to: '/notes', label: 'المعرفة', icon: NotebookPen }
]

type When = 'today' | 'tomorrow' | 'none'

/** A due date is a deadline: an untimed task added for a day is due at its end. */
const dueFor = (when: When): string | undefined => {
  if (when === 'none') return undefined
  const d = new Date()
  if (when === 'tomorrow') d.setDate(d.getDate() + 1)
  // end of that day on the device's own clock: building the ISO from a local
  // date string with a trailing Z would shift it into the next day.
  d.setHours(23, 59, 0, 0)
  return d.toISOString()
}

function QuickAdd() {
  const open = useUi(s => s.quickAdd)
  const close = useUi(s => s.closeQuickAdd)
  const [title, setTitle] = useState('')
  const [when, setWhen] = useState<When>('today')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const clean = title.trim()
    if (!clean || saving) return
    setSaving(true)
    try {
      await createTask({ title: clean, dueAt: dueFor(when) })
      setTitle('')
      setWhen('today')
      close()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={close} title="مهمة جديدة">
      <input
        className="fw-input"
        value={title}
        onChange={e => setTitle(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') void save()
        }}
        placeholder="هتعمل إيه؟"
        aria-label="عنوان المهمة"
        autoFocus
      />
      <div className="fw-inline" style={{ marginTop: 'var(--fw-s3)' }}>
        {(['today', 'tomorrow', 'none'] as When[]).map(w => (
          <Chip key={w} tone={when === w ? 'gold' : 'plain'} onClick={() => setWhen(w)}>
            {w === 'today' ? 'النهاردة' : w === 'tomorrow' ? 'بكرة' : 'من غير موعد'}
          </Chip>
        ))}
      </div>
      <div className="fw-inline" style={{ marginTop: 'var(--fw-s4)' }}>
        <Btn kind="primary" onClick={() => void save()} disabled={!title.trim() || saving}>
          ضيف
        </Btn>
        <Btn kind="plain" onClick={close}>
          إلغاء
        </Btn>
      </div>
    </Sheet>
  )
}

export default function Shell() {
  const openQuickAdd = useUi(s => s.openQuickAdd)

  return (
    <div className="fw-app">
      <div className="fw-screen">
        <Outlet />
      </div>

      <nav className="fw-shelf" aria-label="التنقل">
        {TABS.slice(0, 2).map(t => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => cn('fw-shelf__tab', isActive && 'on')}>
            <t.icon />
            <span>{t.label}</span>
          </NavLink>
        ))}

        <button type="button" className="fw-shelf__fab" onClick={openQuickAdd} aria-label="إضافة سريعة">
          <Plus />
        </button>

        {TABS.slice(2).map(t => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => cn('fw-shelf__tab', isActive && 'on')}>
            <t.icon />
            <span>{t.label}</span>
          </NavLink>
        ))}
      </nav>

      <QuickAdd />
    </div>
  )
}

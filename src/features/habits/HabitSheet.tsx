import { useEffect, useState, type ReactElement } from 'react'
import { Icon } from '../../design/icons'
import { Btn, Sheet } from '../../design/primitives'
import type { Habit } from '../../core'

const GLYPHS: { key: string; node: ReactElement; label: string }[] = [
  { key: 'heart', node: <Icon.heart size={17} />, label: 'صحة' },
  { key: 'water', node: <Icon.water size={17} />, label: 'مياه' },
  { key: 'book', node: <Icon.book size={17} />, label: 'قراية' },
  { key: 'gym', node: <Icon.gym size={17} />, label: 'تمرين' },
  { key: 'moon', node: <Icon.moon size={17} />, label: 'نوم' },
  { key: 'pen', node: <Icon.pen size={17} />, label: 'كتابة' },
  { key: 'sun', node: <Icon.sun size={17} />, label: 'صباح' },
  { key: 'flame', node: <Icon.flame size={17} />, label: 'التزام' }
]

export function HabitSheet({
  open,
  habit,
  onClose,
  onSave,
  onArchive
}: {
  open: boolean
  /** an existing habit means edit, nothing means create */
  habit?: Habit
  onClose: () => void
  onSave: (patch: { name: string; icon: string; targetPerWeek: number }) => void
  onArchive?: () => void
}) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('heart')
  const [target, setTarget] = useState(7)

  useEffect(() => {
    if (!open) return
    setName(habit?.name ?? '')
    setIcon(habit?.icon ?? 'heart')
    setTarget(habit?.targetPerWeek ?? 7)
  }, [open, habit])

  const save = () => {
    if (!name.trim()) return
    onSave({ name: name.trim(), icon, targetPerWeek: target })
  }

  return (
    <Sheet open={open} onClose={onClose} title={habit ? 'تعديل العادة' : 'عادة جديدة'}>
      <input
        className="fw-input"
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="مثال: أشرب ٨ كبايات مياه"
        aria-label="اسم العادة"
        autoFocus
      />

      <div className="fw-editor__row">
        <span className="fw-editor__k">الشكل</span>
        <div className="fw-glyphs">
          {GLYPHS.map(g => (
            <button
              key={g.key}
              type="button"
              className={`fw-glyph${icon === g.key ? ' on' : ''}`}
              onClick={() => setIcon(g.key)}
              aria-label={g.label}
              aria-pressed={icon === g.key}
            >
              {g.node}
            </button>
          ))}
        </div>
      </div>

      <div className="fw-editor__row">
        <span className="fw-editor__k">مرات الأسبوع</span>
        <div className="fw-chips">
          {[1, 2, 3, 4, 5, 6, 7].map(n => (
            <button
              key={n}
              type="button"
              className={`fw-chip${target === n ? ' fw-chip--gold' : ''}`}
              onClick={() => setTarget(n)}
              aria-pressed={target === n}
              aria-label={`${n} في الأسبوع`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <p className="fw-hint">{target === 7 ? 'كل يوم.' : `${target} أيام في الأسبوع، وأنت اللي تختار الأيام.`}</p>

      <Btn kind="primary" className="fw-btn--block" onClick={save} disabled={!name.trim()}>
        {habit ? 'احفظ التعديل' : 'أضف العادة'}
      </Btn>

      {habit && onArchive && (
        <button type="button" className="fw-link-danger" onClick={onArchive}>
          أرشفة العادة (التاريخ بيفضل محفوظ)
        </button>
      )}
    </Sheet>
  )
}

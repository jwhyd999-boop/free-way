import { useEffect, useState, type ReactElement } from 'react'
import { Icon } from '../../design/icons'
import { Btn, Sheet } from '../../design/primitives'
import { WEEK_LETTERS, type Habit } from '../../core'

/** the letters run Saturday to Friday; each one carries its JS getDay value */
const WEEK_GETDAY = [6, 0, 1, 2, 3, 4, 5]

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
  onSave: (patch: { name: string; icon: string; targetPerWeek: number; days: number[] }) => void
  onArchive?: () => void
}) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('heart')
  const [target, setTarget] = useState(7)
  const [days, setDays] = useState<number[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setSaving(false)
    setName(habit?.name ?? '')
    setIcon(habit?.icon ?? 'heart')
    setTarget(habit?.targetPerWeek ?? 7)
    setDays(habit?.days ?? [])
  }, [open, habit])

  const save = () => {
    if (!name.trim() || saving) return
    setSaving(true)
    onSave({ name: name.trim(), icon, targetPerWeek: days.length ? days.length : target, days })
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
              className={`fw-chip${target === n && !days.length ? ' fw-chip--gold' : ''}`}
              onClick={() => {
                // a weekly count and fixed days are two shapes; picking the
                // count drops the fixed days instead of silently ignoring it
                setTarget(n)
                setDays([])
              }}
              aria-pressed={target === n && !days.length}
              aria-label={`${n} في الأسبوع`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <div className="fw-editor__row">
        <span className="fw-editor__k">أيام محددة</span>
        <div className="fw-chips">
          {WEEK_LETTERS.map((l, i) => {
            const d = WEEK_GETDAY[i]
            const on = days.includes(d)
            return (
              <button
                key={d}
                type="button"
                className={`fw-chip${on ? ' fw-chip--gold' : ''}`}
                aria-pressed={on}
                aria-label={`يوم ${['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'][i]}`}
                onClick={() => setDays(list => (on ? list.filter(x => x !== d) : [...list, d]))}
              >
                {l}
              </button>
            )
          })}
        </div>
      </div>

      <p className="fw-hint">
        {days.length
          ? `مجدولة ${days.length} أيام. الأيام التانية مش بتتحسب ومش بتكسر السلسلة.`
          : target === 7
            ? 'كل يوم.'
            : `${target} أيام في الأسبوع، وأنت اللي تختار الأيام.`}
      </p>

      <Btn kind="primary" className="fw-btn--block" onClick={save} disabled={!name.trim() || saving}>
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

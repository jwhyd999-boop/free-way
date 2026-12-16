import { useState } from 'react'
import { Icon } from '../../design/icons'
import { Btn, Chip, Sheet } from '../../design/primitives'
import { DateField } from '../../design/DateField'
import { uid, ymd, type Project, type Task, type Subtask } from '../../core'
import { removeTask, updateTask } from '../../data/repo'
import { PRIORITY_LABEL, RECURRENCE_LABEL } from './selectors'
import './tasks.css'

const PRIORITIES: Task['priority'][] = ['critical', 'high', 'medium', 'low']

const dayOf = (iso?: string) => (iso ? iso.slice(0, 10) : '')

/** Keeping the time of day when only the date is edited avoids a silent 23:59 rewrite. */
const withDay = (current: string | undefined, day: string): string | undefined => {
  if (!day) return undefined
  const [y, m, d] = day.split('-').map(Number)
  const prev = current ? new Date(current) : null
  const next = new Date(y, m - 1, d, prev ? prev.getHours() : 23, prev ? prev.getMinutes() : 59, 0, 0)
  return next.toISOString()
}

export default function TaskEditor({
  task,
  projects,
  onClose
}: {
  task: Task
  projects: Project[]
  onClose: () => void
}) {
  const [draft, setDraft] = useState<Task>(task)
  const [sub, setSub] = useState('')
  const [saving, setSaving] = useState(false)

  const patch = (p: Partial<Task>) => setDraft(d => ({ ...d, ...p }))

  const addSub = () => {
    const title = sub.trim()
    if (!title) return
    const next: Subtask = { id: uid(), title, done: false }
    patch({ subtasks: [...draft.subtasks, next] })
    setSub('')
  }

  const save = async () => {
    if (!draft.title.trim() || saving) return
    setSaving(true)
    try {
      await updateTask(draft.id, {
        title: draft.title.trim(),
        description: draft.description,
        priority: draft.priority,
        projectId: draft.projectId || undefined,
        dueAt: draft.dueAt,
        recurrence: draft.dueAt ? draft.recurrence : undefined,
        estimateMin: draft.estimateMin,
        tags: draft.tags,
        subtasks: draft.subtasks
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const drop = async () => {
    await removeTask(draft.id)
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title="المهمة">
      <input
        className="fw-input"
        value={draft.title}
        onChange={e => patch({ title: e.target.value })}
        aria-label="عنوان المهمة"
        placeholder="عنوان المهمة"
      />

      <div className="fw-editor__row">
        <span className="fw-editor__k">الأولوية</span>
        <div className="fw-chips">
          {PRIORITIES.map(p => (
            <Chip key={p} tone={draft.priority === p ? 'gold' : 'plain'} onClick={() => patch({ priority: p })}>
              {PRIORITY_LABEL[p]}
            </Chip>
          ))}
        </div>
      </div>

      <div className="fw-editor__row">
        <span className="fw-editor__k">الموعد</span>
        <div className="fw-editor__line">
          {draft.dueAt ? (
            <DateField
              value={dayOf(draft.dueAt)}
              onChange={day => patch({ dueAt: withDay(draft.dueAt, day) })}
              label="تاريخ الاستحقاق"
            />
          ) : (
            <Chip onClick={() => patch({ dueAt: withDay(undefined, ymd(new Date())) })}>حدد تاريخ</Chip>
          )}
          {draft.dueAt && (
            <button type="button" className="fw-editor__clear" onClick={() => patch({ dueAt: undefined })} aria-label="شيل الموعد">
              <Icon.close size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="fw-editor__row">
        <span className="fw-editor__k">تكرار</span>
        <div className="fw-chips">
          <Chip tone={!draft.recurrence ? 'gold' : 'plain'} onClick={() => patch({ recurrence: undefined })}>
            مرة واحدة
          </Chip>
          {(['daily', 'weekly', 'monthly'] as const).map(freq => (
            <Chip
              key={freq}
              tone={draft.recurrence?.freq === freq ? 'gold' : 'plain'}
              onClick={() => patch({ recurrence: { freq, interval: 1 } })}
            >
              {RECURRENCE_LABEL[freq]}
            </Chip>
          ))}
        </div>
      </div>
      {draft.recurrence && !draft.dueAt && (
        <p className="fw-hint">اختار تاريخ الاستحقاق الأول، والتكرار بيبدأ منه.</p>
      )}

      <div className="fw-editor__row">
        <span className="fw-editor__k">المدة</span>
        <input
          type="number"
          min={0}
          step={5}
          className="fw-input fw-input--sm"
          value={draft.estimateMin ?? ''}
          onChange={e => patch({ estimateMin: e.target.value ? Number(e.target.value) : undefined })}
          placeholder="دقايق"
          aria-label="المدة بالدقايق"
        />
      </div>

      {projects.length > 0 && (
        <div className="fw-editor__row">
          <span className="fw-editor__k">المشروع</span>
          <select
            className="fw-input fw-input--sm"
            value={draft.projectId ?? ''}
            onChange={e => patch({ projectId: e.target.value || undefined })}
            aria-label="المشروع"
          >
            <option value="">من غير مشروع</option>
            {projects.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="fw-editor__row">
        <span className="fw-editor__k">وسوم</span>
        <input
          className="fw-input fw-input--sm"
          value={draft.tags.join('، ')}
          onChange={e =>
            patch({
              tags: e.target.value
                .split(/[،,]/)
                .map(s => s.trim())
                .filter(Boolean)
            })
          }
          placeholder="شغل، شخصي"
          aria-label="وسوم"
        />
      </div>

      <textarea
        className="fw-input fw-input--area"
        value={draft.description}
        onChange={e => patch({ description: e.target.value })}
        placeholder="تفاصيل أكتر…"
        aria-label="الوصف"
        rows={3}
      />

      <div className="fw-editor__row fw-editor__row--col">
        <span className="fw-editor__k">خطوات</span>
        {draft.subtasks.map(s => (
          <label key={s.id} className="fw-sub">
            <input
              type="checkbox"
              checked={s.done}
              onChange={() =>
                patch({ subtasks: draft.subtasks.map(x => (x.id === s.id ? { ...x, done: !x.done } : x)) })
              }
            />
            <span className={s.done ? 'is-done' : undefined}>{s.title}</span>
            <button
              type="button"
              className="fw-editor__clear"
              onClick={() => patch({ subtasks: draft.subtasks.filter(x => x.id !== s.id) })}
              aria-label={`شيل ${s.title}`}
            >
              <Icon.close size={14} />
            </button>
          </label>
        ))}
        <div className="fw-editor__line">
          <input
            className="fw-input fw-input--sm"
            value={sub}
            onChange={e => setSub(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addSub()
              }
            }}
            placeholder="خطوة جديدة"
            aria-label="خطوة جديدة"
          />
          <button type="button" className="fw-editor__clear" onClick={addSub} aria-label="ضيف خطوة">
            <Icon.plusSolid size={16} />
          </button>
        </div>
      </div>

      <div className="fw-editor__acts">
        <Btn kind="primary" onClick={() => void save()} disabled={!draft.title.trim() || saving}>
          حفظ
        </Btn>
        <Btn kind="plain" onClick={() => void drop()}>
          <Icon.trash size={15} />
          احذف
        </Btn>
      </div>
    </Sheet>
  )
}

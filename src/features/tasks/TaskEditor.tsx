import { useEffect, useState } from 'react'
import { Icon } from '../../design/icons'
import { Btn, Chip, Sheet } from '../../design/primitives'
import { DateField } from '../../design/DateField'
import { SwipeRow } from '../../design/swipe'
import { useToast } from '../../app/toast'
import { useSettings } from '../../data/live'
import {
  db,
  longDateTime,
  uid,
  ymd,
  type Attachment,
  type Project,
  type Task,
  type Subtask,
  type Template
} from '../../core'
import {
  addTaskFile,
  dropTaskFile,
  fileSize,
  openNoteFile,
  removeTask,
  removeTemplate,
  saveTemplate,
  taskFiles,
  updateTask
} from '../../data/repo'
import {
  PRIORITY_LABEL,
  RECURRENCE_LABEL,
  REMINDER_LABEL,
  blockersOf,
  makesLoop,
  reminderFor,
  reminderLead,
  type ReminderLead
} from './selectors'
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
  others,
  onClose
}: {
  task: Task
  projects: Project[]
  /** the rest of the tasks: dependencies and template names come from them */
  others: Task[]
  onClose: () => void
}) {
  const [draft, setDraft] = useState<Task>(task)
  const [sub, setSub] = useState('')
  const [saving, setSaving] = useState(false)
  const [files, setFiles] = useState<Attachment[]>([])
  const [tpls, setTpls] = useState<Template[]>([])
  const [tplName, setTplName] = useState('')
  const [showTpl, setShowTpl] = useState(false)
  const [showBlockers, setShowBlockers] = useState(false)
  const push = useToast(st => st.push)
  const settings = useSettings()
  const alertsOn = Boolean(settings?.notifications && settings?.notifTasks)

  useEffect(() => {
    let alive = true
    void taskFiles(task.id).then(rows => alive && setFiles(rows))
    void db.templates.toArray().then(rows => alive && setTpls(rows.sort((a, b) => a.name.localeCompare(b.name))))
    return () => {
      alive = false
    }
  }, [task.id])

  const lead = reminderLead(draft)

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
        reminderAt: draft.dueAt ? draft.reminderAt : undefined,
        blockedBy: draft.blockedBy ?? [],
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
        <span className="fw-editor__k">تنبيه</span>
        <div className="fw-chips">
          {(['none', 'due', 'm10', 'h1'] as const).map(k => (
            <Chip
              key={k}
              tone={lead === k ? 'gold' : 'plain'}
              onClick={() => patch({ reminderAt: reminderFor(draft.dueAt, k as ReminderLead) })}
            >
              {REMINDER_LABEL[k]}
            </Chip>
          ))}
          <Chip tone={lead === 'custom' ? 'gold' : 'plain'} onClick={() => patch({ reminderAt: reminderFor(draft.dueAt, 'm10') })}>
            مخصص
          </Chip>
        </div>
      </div>
      {!draft.dueAt && <p className="fw-hint">التنبيه بيتعلق بتاريخ الاستحقاق، فاختار الموعد الأول.</p>}
      {draft.dueAt && draft.reminderAt && (
        <p className="fw-hint">
          هيفكرك {longDateTime(draft.reminderAt)}
          {alertsOn ? '' : ' — بس التنبيهات مقفولة من الإعدادات، افتحها عشان الإشعار يوصلك.'}
        </p>
      )}

      <div className="fw-editor__row">
        <span className="fw-editor__k">متوقف على</span>
        <div className="fw-chips">
          {blockersOf(draft, others).map(b => (
            <Chip
              key={b.id}
              tone={b.status === 'done' ? 'plain' : 'gold'}
              onClick={() => patch({ blockedBy: (draft.blockedBy ?? []).filter(id => id !== b.id) })}
            >
              {b.title}
            </Chip>
          ))}
          <Chip tone="plain" onClick={() => setShowBlockers(v => !v)}>
            {showBlockers ? 'اقفل' : 'اختار مهمة'}
          </Chip>
        </div>
      </div>
      {showBlockers && (
        <div className="fw-picklist">
          {others
            .filter(t => t.status !== 'done' && t.status !== 'archived' && !(draft.blockedBy ?? []).includes(t.id))
            .slice(0, 12)
            .map(t => (
              <button
                type="button"
                key={t.id}
                className="fw-picklist__i"
                disabled={makesLoop(draft, t.id, others)}
                onClick={() => patch({ blockedBy: [...(draft.blockedBy ?? []), t.id] })}
              >
                {t.title}
              </button>
            ))}
        </div>
      )}

      <div className="fw-editor__row">
        <span className="fw-editor__k">قالب</span>
        <div className="fw-chips">
          {tpls.map(tp => (
            <Chip
              key={tp.id}
              tone="plain"
              onClick={() =>
                patch({
                  title: draft.title.trim() ? draft.title : tp.title,
                  description: tp.description,
                  priority: tp.priority,
                  estimateMin: tp.estimateMin,
                  tags: tp.tags,
                  subtasks: tp.subtasks.map(title => ({ id: uid(), title, done: false }))
                })
              }
            >
              {tp.name}
            </Chip>
          ))}
          <Chip tone="plain" onClick={() => setShowTpl(v => !v)}>
            قالب جديد
          </Chip>
        </div>
      </div>
      {showTpl && (
        <div className="fw-editor__line">
          <input
            className="fw-input fw-input--sm"
            value={tplName}
            onChange={e => setTplName(e.target.value)}
            placeholder="اسم القالب"
            aria-label="اسم القالب"
          />
          <Btn
            kind="plain"
            onClick={() => {
              void saveTemplate(draft, tplName).then(tp => {
                setTpls(list => [...list.filter(x => x.name !== tp.name), tp].sort((a, b) => a.name.localeCompare(b.name)))
                setTplName('')
                setShowTpl(false)
                push(`اتحفظ القالب: ${tp.name}`)
              })
            }}
          >
            احفظ
          </Btn>
        </div>
      )}
      {showTpl && tpls.length > 0 && (
        <div className="fw-picklist">
          {tpls.map(tp => (
            <div key={tp.id} className="fw-picklist__row">
              <span>{tp.name}</span>
              <button
                type="button"
                className="fw-editor__clear"
                aria-label={`امسح قالب ${tp.name}`}
                onClick={() => {
                  void removeTemplate(tp.id).then(() => setTpls(list => list.filter(x => x.id !== tp.id)))
                }}
              >
                <Icon.trash size={14} />
              </button>
            </div>
          ))}
        </div>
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

      <div className="fw-files">
        {files.map(f => (
          <SwipeRow
            key={f.id}
            label="اسحب أكتر للحذف"
            onDelete={() => {
              void dropTaskFile(f).then(() => setFiles(list => list.filter(x => x.id !== f.id)))
            }}
          >
            <button type="button" className="fw-file" onClick={() => void openNoteFile(f)}>
              <Icon.download size={16} />
              <span className="fw-file__n">{f.name}</span>
              <span className="fw-file__s">{fileSize(f.size)}</span>
            </button>
          </SwipeRow>
        ))}
        <label className="fw-file fw-file--add">
          <Icon.plus size={16} />
          <span className="fw-file__n">أضف ملف للمهمة</span>
          <input
            type="file"
            className="fw-file__input"
            aria-label="اختر ملف للمهمة"
            onChange={e => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              void addTaskFile(draft.id, file).then(async () => setFiles(await taskFiles(draft.id)))
            }}
          />
        </label>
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

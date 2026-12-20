import { useEffect, useState } from 'react'
import { Icon } from '../../design/icons'
import { Btn, Chip, Sheet } from '../../design/primitives'
import { DateField } from '../../design/DateField'
import { TimeField } from '../../design/TimeField'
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
  restoreTasks,
  saveTemplate,
  taskFiles,
  updateTask
} from '../../data/repo'
import {
  PRIORITY_LABEL,
  RECURRENCE_LABEL,
  REMINDER_LABEL,
  blockersOf,
  localDay,
  makesLoop,
  reminderFor,
  reminderLead,
  shiftReminder,
  type ReminderLead
} from './selectors'
import './tasks.css'

const PRIORITIES: Task['priority'][] = ['critical', 'high', 'medium', 'low']

const dayOf = (iso?: string) => localDay(iso) ?? ''
const timeOf = (iso?: string) => {
  if (!iso) return '10:00'
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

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
  const [blockerQuery, setBlockerQuery] = useState('')
  const [tagsRaw, setTagsRaw] = useState(task.tags.join('، '))
  const [showCustomReminder, setShowCustomReminder] = useState(false)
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
        startAt: draft.startAt,
        pinned: draft.pinned,
        dueAt: draft.dueAt,
        recurrence: draft.dueAt ? draft.recurrence : undefined,
        reminderAt: draft.dueAt ? draft.reminderAt : undefined,
        blockedBy: draft.blockedBy ?? [],
        estimateMin: draft.estimateMin,
        tags: draft.tags,
        subtasks: draft.subtasks
      })
      onClose()
    } catch {
      push('معرفناش نحفظ المهمة، جرّب تاني')
    } finally {
      setSaving(false)
    }
  }

  const drop = async () => {
    const copy = { ...task, ...draft, title: draft.title.trim() || task.title }
    await removeTask(draft.id)
    onClose()
    push('اتحذفت المهمة', { label: 'تراجع', run: () => void restoreTasks([copy]) })
  }

  /** Moving the due date moves the reminder with it, same distance. */
  const setDue = (dueAt: string | undefined) =>
    patch({
      dueAt,
      reminderAt: dueAt ? shiftReminder(draft.dueAt, dueAt, draft.reminderAt) : undefined,
      recurrence: dueAt ? draft.recurrence : undefined
    })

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
              onChange={day => setDue(withDay(draft.dueAt, day))}
              label="تاريخ الاستحقاق"
            />
          ) : (
            <Chip onClick={() => setDue(withDay(undefined, ymd(new Date())))}>حدد تاريخ</Chip>
          )}
          {draft.dueAt && (
            <button type="button" className="fw-editor__clear" onClick={() => setDue(undefined)} aria-label="شيل الموعد">
              <Icon.close size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="fw-editor__row">
        <span className="fw-editor__k">البداية</span>
        <div className="fw-editor__line">
          {draft.startAt ? (
            <>
              <DateField
                value={dayOf(draft.startAt)}
                onChange={day => patch({ startAt: withDay(draft.startAt, day) })}
                label="تاريخ البداية"
              />
              <TimeField
                value={timeOf(draft.startAt)}
                label="وقت البداية"
                onChange={hhmm => {
                  const [h, m] = hhmm.split(':').map(Number)
                  const d = new Date(draft.startAt!)
                  d.setHours(h, m, 0, 0)
                  patch({ startAt: d.toISOString() })
                }}
              />
              <button
                type="button"
                className="fw-editor__clear"
                onClick={() => patch({ startAt: undefined })}
                aria-label="شيل البداية"
              >
                <Icon.close size={15} />
              </button>
            </>
          ) : (
            <Chip
              onClick={() => {
                const d = new Date()
                d.setHours(10, 0, 0, 0)
                patch({ startAt: d.toISOString() })
              }}
            >
              حدد بداية
            </Chip>
          )}
          <Chip tone={draft.pinned ? 'gold' : 'plain'} onClick={() => patch({ pinned: !draft.pinned })}>
            {draft.pinned ? 'مثبتة فوق' : 'ثبّتها فوق'}
          </Chip>
        </div>
      </div>
      {draft.startAt && draft.dueAt && draft.startAt > draft.dueAt && (
        <p className="fw-hint">البداية بعد الموعد النهائي، راجع التاريخين.</p>
      )}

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
              onClick={() => patch({ recurrence: { ...draft.recurrence, freq, interval: draft.recurrence?.interval ?? 1 } })}
            >
              {RECURRENCE_LABEL[freq]}
            </Chip>
          ))}
        </div>
      </div>
      {draft.recurrence && !draft.dueAt && (
        <p className="fw-hint">اختار تاريخ الاستحقاق الأول، والتكرار بيبدأ منه.</p>
      )}
      {draft.recurrence && draft.dueAt && (
        <div className="fw-editor__line">
          <span className="fw-meta">كل</span>
          <input
            type="number"
            min={1}
            max={30}
            className="fw-input fw-input--sm"
            value={draft.recurrence.interval}
            aria-label="فاصل التكرار"
            onChange={e => {
              const n = Math.min(30, Math.max(1, Math.floor(Number(e.target.value)) || 1))
              patch({ recurrence: { ...draft.recurrence!, interval: n } })
            }}
          />
          <span className="fw-meta">
            {draft.recurrence.freq === 'daily' ? 'يوم' : draft.recurrence.freq === 'weekly' ? 'أسبوع' : 'شهر'}
          </span>
          {draft.recurrence.until ? (
            <>
              <DateField
                value={draft.recurrence.until.slice(0, 10)}
                label="نهاية التكرار"
                onChange={day => patch({ recurrence: { ...draft.recurrence!, until: day || undefined } })}
              />
              <button
                type="button"
                className="fw-editor__clear"
                aria-label="شيل نهاية التكرار"
                onClick={() => patch({ recurrence: { ...draft.recurrence!, until: undefined } })}
              >
                <Icon.close size={15} />
              </button>
            </>
          ) : (
            <Chip onClick={() => patch({ recurrence: { ...draft.recurrence!, until: dayOf(draft.dueAt) } })}>
              لحد تاريخ
            </Chip>
          )}
        </div>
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
          <Chip
            tone={lead === 'custom' || showCustomReminder ? 'gold' : 'plain'}
            onClick={() => {
              setShowCustomReminder(v => !v)
              if (!draft.reminderAt && draft.dueAt)
                patch({ reminderAt: reminderFor(draft.dueAt, 'h1') })
            }}
          >
            مخصص
          </Chip>
        </div>
      </div>
      {(showCustomReminder || lead === 'custom') && draft.dueAt && draft.reminderAt && (
        <div className="fw-editor__line">
          <DateField
            value={dayOf(draft.reminderAt)}
            label="تاريخ التنبيه"
            onChange={day => patch({ reminderAt: withDay(draft.reminderAt, day) })}
          />
          <TimeField
            value={timeOf(draft.reminderAt)}
            label="وقت التنبيه"
            onChange={hhmm => {
              const [h, m] = hhmm.split(':').map(Number)
              const d = new Date(draft.reminderAt!)
              d.setHours(h, m, 0, 0)
              patch({ reminderAt: d.toISOString() })
            }}
          />
        </div>
      )}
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
          <input
            className="fw-input fw-input--sm"
            value={blockerQuery}
            onChange={e => setBlockerQuery(e.target.value)}
            placeholder="ابحث عن مهمة…"
            aria-label="بحث في المهام المتاحة"
          />
          {others
            .filter(
              t =>
                t.status !== 'done' &&
                t.status !== 'archived' &&
                !(draft.blockedBy ?? []).includes(t.id) &&
                t.title.includes(blockerQuery.trim())
            )
            .slice(0, 20)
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
              onClick={() => {
                setTagsRaw(tp.tags.join('، '))
                patch({
                  title: draft.title.trim() ? draft.title : tp.title,
                  description: tp.description,
                  priority: tp.priority,
                  estimateMin: tp.estimateMin,
                  tags: tp.tags,
                  subtasks: tp.subtasks.map(title => ({ id: uid(), title, done: false }))
                })
              }}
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
          onChange={e => {
            const n = Number(e.target.value)
            patch({
              estimateMin: e.target.value && Number.isFinite(n) ? Math.min(10080, Math.max(0, Math.round(n))) : undefined
            })
          }}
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
          value={tagsRaw}
          onChange={e => {
            // the raw text stays as typed (trailing comma and all); the parsed
            // tags ride along in the draft
            setTagsRaw(e.target.value)
            patch({
              tags: e.target.value
                .split(/[،,]/)
                .map(s => s.trim().replace(/^#+/, ''))
                .filter(Boolean)
            })
          }}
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
              onClick={e => {
                e.preventDefault()
                patch({ subtasks: draft.subtasks.filter(x => x.id !== s.id) })
              }}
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

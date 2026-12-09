import { useEffect, useRef, useState } from 'react'
import { useApp } from './store'
import { FwIcon } from './icons'
import { useNav } from './nav'
import { Sheet, Field, useT, PRIO_COLOR, Confirm } from './ui'
import { uploadAttachment, removeAttachment, signedUrl, pushTemplate, pushTask } from './sync'
import { db, uid, nowISO, PRIORITIES, type Attachment, type Template, type Task, type Priority, type Status, type Recurrence } from './core'

const ESTS = [5, 15, 30, 45, 60, 90, 120]

const toLocalInput = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : undefined)

export function TaskEditor() {
  const t = useT()
  const { taskId, newTask, openTask, setNewTask } = useNav()
  const { tasks, projects, goals, createTask, saveTask, removeTask, duplicateTask, postponeTask } = useApp()
  const [askDelete, setAskDelete] = useState(false)
  const [draft, setDraft] = useState<Task | null>(null)
  const [sub, setSub] = useState('')
  const [files, setFiles] = useState<Attachment[]>([])
  const [tpls, setTpls] = useState<Template[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  const open = newTask || !!taskId
  useEffect(() => {
    if (newTask) {
      setDraft({
        id: uid(), title: '', description: '', status: 'todo', priority: 'medium', tags: [],
        subtasks: [], blockedBy: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        order: Date.now(), postponeCount: 0
      })
    } else if (taskId) {
      const found = tasks.find(x => x.id === taskId)
      setDraft(found ? { ...found, subtasks: [...found.subtasks], tags: [...found.tags] } : null)
    }
  }, [taskId, newTask, tasks])

  // attachments and templates live on the device only, so they are read straight from the database
  useEffect(() => {
    if (!newTask && !taskId) return
    let alive = true
    const id = taskId ?? draft?.id ?? ''
    db.attachments.where('ownerId').equals(id).toArray()
      .then(a => { if (alive) setFiles(a.sort((x, y) => x.createdAt.localeCompare(y.createdAt))) })
      .catch(() => {})
    db.templates.toArray().then(tp => { if (alive) setTpls(tp) }).catch(() => {})
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newTask, taskId])

  const close = () => { openTask(null); setNewTask(false); setDraft(null) }
  if (!open || !draft) return null

  const patch = (p: Partial<Task>) => setDraft(d => (d ? { ...d, ...p } : d))
  const isNew = !tasks.some(x => x.id === draft.id)

  const save = async () => {
    if (!draft.title.trim()) return
    if (isNew) await createTask(draft)
    else await saveTask(draft)
    close()
  }

  const addFiles = async (list: FileList | null) => {
    if (!list || !draft) return
    for (const f of Array.from(list)) {
      if (f.size > 25 * 1024 * 1024) { window.alert(t('fileTooBig')); continue }
      const a: Attachment = {
        id: uid(), ownerType: 'task', ownerId: draft.id, name: f.name,
        mime: f.type || 'application/octet-stream', size: f.size, blob: f, createdAt: nowISO()
      }
      await db.attachments.put(a)
      // the task row has to exist before the file row can point at it
      pushTask(draft)
      // the file stays on the device if the upload cannot finish; it is retried on the next open
      void uploadAttachment(a).then(p => { if (p) setFiles(fs => fs.map(x => x.id === a.id ? { ...x, path: p } : x)) })
    }
    setFiles(await db.attachments.where('ownerId').equals(draft.id).toArray())
  }
  const dropFile = async (a: Attachment) => {
    await removeAttachment(a)
    setFiles(f => f.filter(x => x.id !== a.id))
  }
  const openFile = async (a: Attachment) => {
    if (a.path) {
      const url = await signedUrl(a.path)
      if (url) { window.open(url, '_blank'); return }
    }
    if (!a.blob) return
    const url = URL.createObjectURL(a.blob)
    window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 20000)
  }
  const applyTemplate = (tp: Template) => patch({
    title: tp.title, description: tp.description, priority: tp.priority, estimateMin: tp.estimateMin,
    tags: [...tp.tags], subtasks: tp.subtasks.map(x => ({ id: uid(), title: x, done: false }))
  })
  const keepAsTemplate = async () => {
    if (!draft) return
    const name = (window.prompt(t('templateName'), draft.title) || '').trim()
    if (!name) return
    const body = {
      name, title: draft.title, description: draft.description, priority: draft.priority,
      estimateMin: draft.estimateMin, tags: [...draft.tags], subtasks: draft.subtasks.map(x => x.title),
      updatedAt: nowISO()
    }
    // one template per name: asking twice updates it instead of piling up chips
    const sameName = (await db.templates.toArray())
      .filter(x => x.name.trim() === name)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    const same = sameName[0]
    for (const extra of sameName.slice(1)) await db.templates.delete(extra.id)
    const tpl: Template = same ? { ...same, ...body } : { id: uid(), createdAt: nowISO(), ...body }
    await db.templates.put(tpl)
    pushTemplate(tpl)
    setTpls(await db.templates.toArray())
  }

  const setRec = (freq: Recurrence['freq'] | 'none') => {
    if (freq === 'none') return patch({ recurrence: undefined })
    patch({ recurrence: { freq, interval: 1 } })
  }

  return (
    <Sheet open={open} onClose={close} title={isNew ? t('newTask') : t('edit')}>
      <Field label={t('title')}>
        <input value={draft.title} autoFocus onChange={e => patch({ title: e.target.value })} placeholder={t('title')} />
      </Field>
      <Field label={t('details')}>
        <textarea value={draft.description} onChange={e => patch({ description: e.target.value })} />
      </Field>

      <Field label={t('priority')}>
        <div className="chips">
          {PRIORITIES.map(p => (
            <button key={p} className={'chip' + (draft.priority === p ? ' on' : '')} onClick={() => patch({ priority: p as Priority })}>
              <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '99px', background: PRIO_COLOR[p], marginInlineEnd: 6 }} />
              {t(p)}
            </button>
          ))}
        </div>
      </Field>

      <Field label={t('status')}>
        <div className="chips">
          {(['inbox', 'todo', 'doing', 'waiting', 'done'] as Status[]).map(s => (
            <button key={s} className={'chip' + (draft.status === s ? ' on' : '')} onClick={() => patch({ status: s })}>{t(s)}</button>
          ))}
        </div>
      </Field>

      <Field label={t('project')}>
        <div className="chips">
          <button className={'chip' + (!draft.projectId ? ' on' : '')} onClick={() => patch({ projectId: undefined })}>{t('none')}</button>
          {projects.filter(p => !p.archived).map(p => (
            <button key={p.id} className={'chip' + (draft.projectId === p.id ? ' on' : '')} onClick={() => patch({ projectId: p.id })}>{p.emoji} {p.name}</button>
          ))}
        </div>
      </Field>

      <div className="row2">
        <Field label={t('due')}>
          <input type="datetime-local" value={toLocalInput(draft.dueAt)} onChange={e => patch({ dueAt: fromLocalInput(e.target.value) })} />
        </Field>
        <Field label={t('reminder')}>
          <input type="datetime-local" value={toLocalInput(draft.reminderAt)} onChange={e => patch({ reminderAt: fromLocalInput(e.target.value) })} />
        </Field>
      </div>

      <Field label={t('estimate')}>
        <div className="chips">
          {ESTS.map(m => (
            <button key={m} className={'chip' + (draft.estimateMin === m ? ' on' : '')} onClick={() => patch({ estimateMin: m })}>{m} {t('minutes')}</button>
          ))}
        </div>
      </Field>

      <Field label={t('recurrence')}>
        <div className="chips">
          {(['none', 'daily', 'weekly', 'monthly'] as const).map(f => (
            <button key={f} className={'chip' + ((f === 'none' ? !draft.recurrence : draft.recurrence?.freq === f) ? ' on' : '')}
              onClick={() => setRec(f)}>{t(f === 'none' ? 'none' : f)}</button>
          ))}
        </div>
      </Field>

      <Field label={t('subtasks')}>
        <div>
          {draft.subtasks.map(s => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 0' }}>
              <button className={'task'} style={{ padding: 0, margin: 0, border: 0, boxShadow: 'none', background: 'transparent' }}
                onClick={() => patch({ subtasks: draft.subtasks.map(x => x.id === s.id ? { ...x, done: !x.done } : x) })}>
                <span className={'check' + (s.done ? ' on' : '')} style={{ width: 20, height: 20 }}>
                  {s.done && <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5" /></svg>}
                </span>
              </button>
              <input value={s.title} onChange={e => patch({ subtasks: draft.subtasks.map(x => x.id === s.id ? { ...x, title: e.target.value } : x) })}
                style={{ flex: 1, background: 'transparent', border: 0, fontSize: 14, textDecoration: s.done ? 'line-through' : 'none' }} />
              <button className="muted" onClick={() => patch({ subtasks: draft.subtasks.filter(x => x.id !== s.id) })} aria-label="remove"><FwIcon name="x" size={14} /></button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            <input value={sub} onChange={e => setSub(e.target.value)} placeholder={t('addSubtask')}
              style={{ flex: 1, background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 'var(--r-xl)', padding: '9px 12px', fontSize: 13.5 }}
              onKeyDown={e => { if (e.key === 'Enter' && sub.trim()) { patch({ subtasks: [...draft.subtasks, { id: uid(), title: sub.trim(), done: false }] }); setSub('') } }} />
            <button className="btn sm" onClick={() => { if (sub.trim()) { patch({ subtasks: [...draft.subtasks, { id: uid(), title: sub.trim(), done: false }] }); setSub('') } }}>+</button>
          </div>
        </div>
      </Field>

      <Field label={t('attachments')}>
        <div>
          {files.length === 0 && <p className="muted" style={{ fontSize: 12.5 }}>{t('noFiles')}</p>}
          {files.map(a => (
            <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 0' }}>
              <FwIcon name="page" size={16} />
              <button onClick={() => openFile(a)} style={{ flex: 1, textAlign: 'start', background: 'transparent', border: 0, fontSize: 13.5, fontWeight: 700 }}>{a.name}</button>
              <span className="muted" style={{ fontSize: 11.5 }}>
                {a.path ? <span title={t('synced')}>☁ </span> : null}
                <span dir="ltr">{Math.max(1, Math.round(a.size / 1024))} KB</span>
              </span>
              <button className="muted" onClick={() => dropFile(a)} aria-label="remove"><FwIcon name="x" size={14} /></button>
            </div>
          ))}
          <input ref={fileRef} type="file" multiple style={{ display: 'none' }}
            onChange={e => { addFiles(e.target.files); e.currentTarget.value = '' }} />
          <button className="btn sm" style={{ marginTop: 6 }} onClick={() => fileRef.current?.click()}>+ {t('addFile')}</button>
        </div>
      </Field>

      <Field label={t('tags')}>
        <input aria-label="شغل, دراسة" value={draft.tags.join(', ')} placeholder="شغل, دراسة"
          onChange={e => patch({ tags: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} />
      </Field>

      <Field label={t('goals')}>
        <div className="chips">
          <button className={'chip' + (!draft.goalId ? ' on' : '')} onClick={() => patch({ goalId: undefined })}>{t('none')}</button>
          {goals.map(g => (
            <button key={g.id} className={'chip' + (draft.goalId === g.id ? ' on' : '')} onClick={() => patch({ goalId: g.id })}>{g.title}</button>
          ))}
        </div>
      </Field>

      {tpls.length > 0 && (
        <Field label={t('templates')}>
          <div className="chips">
            {tpls.filter((tp, i, arr) => arr.findIndex(x => x.name.trim() === tp.name.trim()) === i).map(tp => (
              <button key={tp.id} className="chip" onClick={() => applyTemplate(tp)}>{tp.name}</button>
            ))}
          </div>
        </Field>
      )}

      <div style={{ display: 'flex', gap: 9, marginTop: 6, flexWrap: 'wrap' }}>
        <button className="btn primary" style={{ flex: 1 }} onClick={save}>{t('save')}</button>
        <button className="btn" onClick={close}>{t('cancel')}</button>
      </div>
      {!isNew && (
        <div style={{ display: 'flex', gap: 9, marginTop: 9, flexWrap: 'wrap' }}>
          <button className="btn sm" onClick={() => { duplicateTask(draft.id); close() }}>{t('duplicate')}</button>
          <button className="btn sm" onClick={keepAsTemplate}>{t('saveAsTemplate')}</button>
          <button className="btn sm" onClick={() => { postponeTask(draft.id); close() }}>{t('postpone')}</button>
          <button className="btn sm" onClick={() => { patch({ status: draft.status === 'archived' ? 'todo' : 'archived' }) }}>{t('archive')}</button>
          <button className="btn sm danger" onClick={() => setAskDelete(true)}>{t('delete')}</button>
        </div>
      )}
      <Confirm
        open={askDelete}
        title={t('delete') + '?'}
        body={draft.title}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        onConfirm={() => { removeTask(draft.id); close() }}
        onClose={() => setAskDelete(false)}
      />
    </Sheet>
  )
}

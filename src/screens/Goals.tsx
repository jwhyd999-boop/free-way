import { useState } from 'react'
import { useApp } from '../store'
import { FwIcon } from '../icons'
import { useT, Sheet, Field, EmptyState, Stagger, StaggerItem } from '../ui'
import { uid, type Goal } from '../core'

export function Goals() {
  const t = useT()
  const { goals, tasks, saveGoal, settings } = useApp()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')

  const progress = (g: Goal) => {
    const linked = tasks.filter(x => x.goalId === g.id)
    const doneTasks = linked.filter(x => x.status === 'done').length
    const doneMs = g.milestones.filter(m => m.done).length
    const total = linked.length + g.milestones.length
    if (!total) return { pct: 0, doneTasks, totalTasks: linked.length }
    return { pct: Math.round(((doneTasks + doneMs) / total) * 100), doneTasks, totalTasks: linked.length }
  }

  const add = async () => {
    if (!title.trim()) return
    await saveGoal({ id: uid(), title: title.trim(), description: '', dueAt: due ? new Date(due).toISOString() : undefined, taskIds: [], milestones: [], createdAt: new Date().toISOString() })
    setTitle(''); setDue(''); setOpen(false)
  }

  return (
    <div>
      <div className="hello" style={{ marginBottom: 14 }}>
        <h1>{t('goals')}</h1>
        <p>{settings.lang === 'ar' ? 'التقدم محسوب من المهام والمحطات الحقيقية' : 'Progress is computed from real tasks and milestones'}</p>
      </div>

      <Stagger>
      {goals.map(g => {
        const p = progress(g)
        return (
          <StaggerItem key={g.id} className="card">
            <div className="h-row">
              <h3>{g.title}</h3>
              <span className="pill accent">{p.pct}%</span>
            </div>
            <div className="proj-bar"><i style={{ width: p.pct + '%' }} /></div>
            <div className="muted" style={{ marginTop: 8 }}>
              {p.doneTasks}/{p.totalTasks} {t('linkedTasks')} · {g.milestones.filter(m => m.done).length}/{g.milestones.length} {t('milestones')}
              {g.dueAt ? ' · ' + new Date(g.dueAt).toLocaleDateString(settings.lang === 'ar' ? 'ar-EG' : 'en-US') : ''}
            </div>
            <div style={{ marginTop: 10 }}>
              {g.milestones.map(m => (
                <button key={m.id} className="settings-row" onClick={() => saveGoal({ ...g, milestones: g.milestones.map(x => x.id === m.id ? { ...x, done: !x.done } : x) })}>
                  <span className="ic">{m.done ? <FwIcon name="check" size={18} /> : <FwIcon name="circle" size={18} />}</span>
                  <span className="lb"><b style={{ textDecoration: m.done ? 'line-through' : 'none' }}>{m.title}</b></span>
                </button>
              ))}
              <button className="btn sm" style={{ marginTop: 8 }}
                onClick={() => {
                  const name = window.prompt(settings.lang === 'ar' ? 'اسم المحطة' : 'Milestone name')
                  if (name) saveGoal({ ...g, milestones: [...g.milestones, { id: uid(), title: name, done: false }] })
                }}>+ {t('milestones')}</button>
            </div>
          </StaggerItem>
        )
      })}
      </Stagger>
      {!goals.length && (
        <EmptyState
          icon="goals"
          title={settings.lang === 'ar' ? 'لسه مفيش هدف' : 'No goals yet'}
          hint={settings.lang === 'ar' ? 'حدد هدف واحد كبير، والتطبيق يقسّمه لمهام ويحسب تقدمك.' : 'Set one bigger goal; the app splits it into tasks and tracks progress.'}
          action={settings.lang === 'ar' ? 'أضف أول هدف' : 'Add your first goal'}
          onAction={() => setOpen(true)} />
      )}
      {goals.length > 0 && <button className="btn primary block" onClick={() => setOpen(true)}>+ {t('addGoal')}</button>}

      <Sheet open={open} onClose={() => setOpen(false)} title={t('addGoal')}>
        <Field label={t('title')}><input value={title} onChange={e => setTitle(e.target.value)} autoFocus /></Field>
        <Field label={t('due')}><input type="date" value={due} onChange={e => setDue(e.target.value)} /></Field>
        <button className="btn primary block" onClick={add}>{t('save')}</button>
      </Sheet>
    </div>
  )
}

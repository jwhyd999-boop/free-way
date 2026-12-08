import { useMemo, useState } from 'react'
import { useApp } from '../store'
import { useNav } from '../nav'
import { useT, TaskRow } from '../ui'
import { PRIORITIES, STATUSES, recommend, type Priority, type Status, type Task } from '../core'

type Sort = 'priority' | 'due' | 'created' | 'title'

export function Tasks() {
  const t = useT()
  const { tasks, projects, settings, bulkUpdate } = useApp()
  const { openTask, setNewTask } = useNav()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<Status | 'all'>('all')
  const [prio, setPrio] = useState<Priority | 'all'>('all')
  const [projectId, setProjectId] = useState<string>('all')
  const [sort, setSort] = useState<Sort>('priority')
  const [groupBy, setGroupBy] = useState<'none' | 'status' | 'priority' | 'project'>('status')
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<string[]>([])

  const filtered = useMemo(() => {
    const scored = recommend(tasks, { weights: settings.weights })
    const scoreOf = new Map(scored.map(s => [s.task.id, s.score]))
    let list = tasks.filter(x => {
      if (status !== 'all' && x.status !== status) return false
      if (status === 'all' && x.status === 'archived') return false
      if (prio !== 'all' && x.priority !== prio) return false
      if (projectId !== 'all' && x.projectId !== projectId) return false
      if (q && !(x.title + ' ' + x.description + ' ' + x.tags.join(' ')).toLowerCase().includes(q.toLowerCase())) return false
      return true
    })
    list = list.slice().sort((a, b) => {
      if (sort === 'priority') return (scoreOf.get(b.id) ?? 0) - (scoreOf.get(a.id) ?? 0)
      if (sort === 'due') return (a.dueAt ? new Date(a.dueAt).getTime() : Infinity) - (b.dueAt ? new Date(b.dueAt).getTime() : Infinity)
      if (sort === 'title') return a.title.localeCompare(b.title)
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
    return list
  }, [tasks, status, prio, projectId, q, sort, settings.weights])

  const groups = useMemo(() => {
    if (groupBy === 'none') return [{ key: 'all', label: t('allTasks'), items: filtered }]
    const map = new Map<string, Task[]>()
    filtered.forEach(x => {
      const key = groupBy === 'status' ? x.status : groupBy === 'priority' ? x.priority : (projects.find(p => p.id === x.projectId)?.name ?? '—')
      map.set(key, [...(map.get(key) ?? []), x])
    })
    return [...map.entries()].map(([key, items]) => ({ key, label: groupBy === 'project' ? key : t(key), items }))
  }, [filtered, groupBy, projects, t])

  const toggleSel = (id: string) => setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])

  return (
    <div>
      <div className="hello" style={{ marginBottom: 12 }}>
        <h1>{t('tasks')}</h1>
        <p>{filtered.length} {t('tasks')} · {tasks.filter(x => x.status !== 'done' && x.status !== 'archived').length} {t('remaining')}</p>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('search')}
          style={{ flex: 1, background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 14, padding: '11px 14px', fontSize: 14 }} />
        <button className="btn" onClick={() => { setSelecting(v => !v); setSelected([]) }}>{selecting ? t('cancel') : '☑'}</button>
        <button className="btn primary" onClick={() => setNewTask(true)}>+</button>
      </div>

      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 8 }}>
        <button className={'chip' + (status === 'all' ? ' on' : '')} onClick={() => setStatus('all')}>{t('all')}</button>
        {STATUSES.map(s => <button key={s} className={'chip' + (status === s ? ' on' : '')} onClick={() => setStatus(s)}>{t(s)}</button>)}
      </div>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 8 }}>
        <button className={'chip' + (prio === 'all' ? ' on' : '')} onClick={() => setPrio('all')}>{t('priority')}</button>
        {PRIORITIES.map(p => <button key={p} className={'chip' + (prio === p ? ' on' : '')} onClick={() => setPrio(p)}>{t(p)}</button>)}
        <button className={'chip' + (projectId !== 'all' ? ' on' : '')} onClick={() => setProjectId('all')}>{t('project')}</button>
        {projects.map(p => <button key={p.id} className={'chip' + (projectId === p.id ? ' on' : '')} onClick={() => setProjectId(p.id)}>{p.emoji} {p.name}</button>)}
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexDirection: 'column' }}>
        <div className="seg">
          {(['priority', 'due', 'created', 'title'] as Sort[]).map(s => (
            <button key={s} className={sort === s ? 'on' : ''} onClick={() => setSort(s)}>{t(s === 'priority' ? 'priority' : s === 'due' ? 'due' : s === 'created' ? 'add' : 'title')}</button>
          ))}
        </div>
        <div className="seg">
          {(['status', 'priority', 'project', 'none'] as const).map(g => (
            <button key={g} className={groupBy === g ? 'on' : ''} onClick={() => setGroupBy(g)}>{t(g === 'none' ? 'all' : g)}</button>
          ))}
        </div>
      </div>

      {selecting && selected.length > 0 && (
        <div className="card tight" style={{ position: 'sticky', top: 4, zIndex: 5 }}>
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            <span className="pill accent">{selected.length}</span>
            <button className="btn sm" onClick={() => { bulkUpdate(selected, { status: 'done', completedAt: new Date().toISOString() }); setSelected([]) }}>{t('done')}</button>
            <button className="btn sm" onClick={() => { bulkUpdate(selected, { priority: 'high' }); setSelected([]) }}>{t('high')}</button>
            <button className="btn sm" onClick={() => { bulkUpdate(selected, { status: 'archived' }); setSelected([]) }}>{t('archive')}</button>
          </div>
        </div>
      )}

      {groups.map(g => (
        <div key={g.key}>
          {groupBy !== 'none' && <div className="section-title">{g.label} · {g.items.length}</div>}
          {g.items.map(x => (
            <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {selecting && (
                <button className={'task'} style={{ width: 26, padding: 0, margin: 0, border: 0, background: 'transparent', boxShadow: 'none' }}
                  onClick={() => toggleSel(x.id)}>
                  <span className={'check' + (selected.includes(x.id) ? ' on' : '')} style={{ width: 22, height: 22 }}>
                    {selected.includes(x.id) && <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5" /></svg>}
                  </span>
                </button>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <TaskRow task={x} onOpen={openTask} hot={x.dueAt ? new Date(x.dueAt) < new Date() && x.status !== 'done' : false} />
              </div>
            </div>
          ))}
          {g.items.length === 0 && <div className="empty">{t('emptyTasks')}</div>}
        </div>
      ))}
    </div>
  )
}

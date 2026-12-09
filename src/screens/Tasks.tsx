import { useMemo, useState } from 'react'
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useApp } from '../store'
import { useNav } from '../nav'
import { useT, TaskRow, EmptyState, Stagger, StaggerItem } from '../ui'
import { PRIORITIES, STATUSES, recommend, type Priority, type Status, type Task } from '../core'
import { conflictTaskIds } from '../engine'
import { FwIcon } from '../icons'

type Sort = 'priority' | 'due' | 'created' | 'title'
const sortCycle: Sort[] = ['priority', 'due', 'created', 'title']
const groupCycle: ('none' | 'status' | 'priority' | 'project')[] = ['status', 'none', 'priority', 'project']

export function Tasks() {
  const t = useT()
  const { tasks, projects, settings, bulkUpdate, saveTask } = useApp()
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

  const conflicts = useMemo(() => conflictTaskIds(tasks), [tasks])

  const toggleSel = (id: string) => setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const flat = groupBy === 'none' && !selecting && !q && status === 'all' && prio === 'all' && projectId === 'all'
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const ids = filtered.map(x => x.id)
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from < 0 || to < 0) return
    const ordered = arrayMove(filtered, from, to)
    const stamp = Date.now()
    ordered.forEach((x, i) => { if (x.order !== stamp + i) saveTask({ ...x, order: stamp + i }) })
  }

  const SortableLine = ({ task }: { task: Task }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
    return (
      <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1 }}
        className="task-line drag-line">
        <button className="drag-handle" {...attributes} {...listeners} aria-label="drag">
          <FwIcon name="dots" size={15} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <TaskRow task={task} onOpen={openTask} conflict={conflicts.has(task.id)} hot={task.dueAt ? new Date(task.dueAt) < new Date() && task.status !== 'done' : false} />
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="hello" style={{ marginBottom: 12 }}>
        <h1>{t('tasks')}</h1>
        <p>{filtered.length} {t('tasks')} · {tasks.filter(x => x.status !== 'done' && x.status !== 'archived').length} {t('remaining')}</p>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('search')}
          style={{ flex: 1, background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--r-xl)', padding: '11px 14px', fontSize: 14 }} />
        <button className="btn" onClick={() => { setSelecting(v => !v); setSelected([]) }}>{selecting ? t('cancel') : <FwIcon name="checkSquare" size={16} />}</button>
        <button className="btn primary" onClick={() => setNewTask(true)}>+</button>
      </div>

      <div className="fw-filters">
        <button className={'chip' + (status === 'all' ? ' on' : '')} onClick={() => setStatus('all')}>{t('all')}</button>
        {STATUSES.map(s => <button key={s} className={'chip' + (status === s ? ' on' : '')} onClick={() => setStatus(status === s ? 'all' : s)}>{t(s)}</button>)}
        <span className="fdiv" />
        {PRIORITIES.map(p => <button key={p} className={'chip' + (prio === p ? ' on' : '')} onClick={() => setPrio(prio === p ? 'all' : p)}>{t(p)}</button>)}
        {projects.length > 0 && <span className="fdiv" />}
        {projects.map(p => <button key={p.id} className={'chip' + (projectId === p.id ? ' on' : '')} onClick={() => setProjectId(projectId === p.id ? 'all' : p.id)}>{p.emoji} {p.name}</button>)}
        <span className="fdiv" />
        <button className="chip" onClick={() => setSort(sortCycle[(sortCycle.indexOf(sort) + 1) % sortCycle.length])}>{t('sort')}: {t(sort === 'priority' ? 'priority' : sort === 'due' ? 'due' : sort === 'created' ? 'add' : 'title')}</button>
        <button className="chip" onClick={() => setGroupBy(groupCycle[(groupCycle.indexOf(groupBy) + 1) % groupCycle.length])}>{t('group')}: {t(groupBy === 'none' ? 'all' : groupBy)}</button>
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

      {tasks.length === 0 && (
        <EmptyState
          icon="tasks"
          title={settings.lang === 'ar' ? 'لسه مفيش مهام' : 'No tasks yet'}
          hint={settings.lang === 'ar'
            ? 'اتكلم بدل ما تكتب: «بكرة ٣ العصر اجتماع» — أو اضغط + وزوّد أول مهمة.'
            : 'Speak instead of typing: "tomorrow 3pm meeting" — or tap + to add your first task.'}
          action={settings.lang === 'ar' ? 'أضف أول مهمة' : 'Add your first task'}
          onAction={() => setNewTask(true)} />
      )}
      {groups.map(g => (
        <div key={g.key}>
          {groupBy !== 'none' && <div className="section-title">{g.label} · {g.items.length}</div>}
          {flat ? (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={g.items.map(x => x.id)} strategy={verticalListSortingStrategy}>
                {g.items.map(x => <SortableLine key={x.id} task={x} />)}
              </SortableContext>
            </DndContext>
          ) : (
          <Stagger>
          {g.items.map(x => (
            <StaggerItem key={x.id} className="task-line">
              {selecting && (
                <button className={'task'} style={{ width: 26, padding: 0, margin: 0, border: 0, background: 'transparent', boxShadow: 'none' }}
                  onClick={() => toggleSel(x.id)}>
                  <span className={'check' + (selected.includes(x.id) ? ' on' : '')} style={{ width: 22, height: 22 }}>
                    {selected.includes(x.id) && <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5" /></svg>}
                  </span>
                </button>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <TaskRow task={x} onOpen={openTask} conflict={conflicts.has(x.id)} hot={x.dueAt ? new Date(x.dueAt) < new Date() && x.status !== 'done' : false} />
              </div>
            </StaggerItem>
          ))}
          </Stagger>
          )}
          {g.items.length === 0 && tasks.length > 0 && <div className="empty">{t('emptyTasks')}</div>}
        </div>
      ))}
    </div>
  )
}

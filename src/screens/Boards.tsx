import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../store'
import { useNav } from '../nav'
import { useT, fmtDate, EmptyState } from '../ui'
import { uid, type Project, type Task } from '../core'

export function Boards() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { tasks, projects, saveTask, saveProject, createTask } = useApp()
  const { openTask, boardProject, setBoardProject, setNewTask } = useNav()
  const active = projects.find(p => p.id === boardProject) ?? projects.filter(p => !p.archived)[0]
  const scrollRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; over: string | null } | null>(null)
  const dragRef = useRef<{ id: string; x0: number; y0: number; active: boolean; timer: number | null } | null>(null)

  useEffect(() => { if (active && boardProject !== active.id) setBoardProject(active.id) }, [active, boardProject, setBoardProject])

  const cols = active?.columns ?? []
  const byCol = useMemo(() => {
    const map: Record<string, Task[]> = {}
    cols.forEach(c => { map[c.status] = tasks.filter(x => x.projectId === active?.id && x.status === c.status) })
    return map
  }, [cols, tasks, active])

  const colAt = (x: number, y: number) => {
    const els = document.querySelectorAll('[data-col]')
    for (const el of Array.from(els)) {
      const r = (el as HTMLElement).getBoundingClientRect()
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return (el as HTMLElement).dataset.col!
    }
    return null
  }

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const down = (x: number, y: number, target: EventTarget | null) => {
      const card = (target as HTMLElement)?.closest?.('[data-card]') as HTMLElement | null
      if (!card) return
      const id = card.dataset.card!
      dragRef.current = { id, x0: x, y0: y, active: false, timer: window.setTimeout(() => {
        if (!dragRef.current) return
        dragRef.current.active = true
        setDrag({ id, x, y, over: null })
        if (navigator.vibrate) navigator.vibrate(12)
      }, 180) }
    }
    const move = (x: number, y: number, e?: Event) => {
      const d = dragRef.current
      if (!d) return
      if (!d.active) {
        if (Math.abs(x - d.x0) > 10 || Math.abs(y - d.y0) > 10) { if (d.timer) clearTimeout(d.timer); dragRef.current = null }
        return
      }
      if (e && e.cancelable) e.preventDefault()
      setDrag({ id: d.id, x, y, over: colAt(x, y) })
    }
    const up = (x: number, y: number) => {
      const d = dragRef.current
      if (!d) return
      if (d.timer) clearTimeout(d.timer)
      if (d.active) {
        const col = colAt(x, y)
        if (col) {
          const task = tasks.find(t2 => t2.id === d.id)
          if (task) saveTask({ ...task, status: col as Task['status'], completedAt: col === 'done' ? new Date().toISOString() : undefined })
        }
        setDrag(null)
      } else {
        openTask(d.id)
      }
      dragRef.current = null
    }

    const ts = (e: TouchEvent) => { if (e.touches.length === 1) down(e.touches[0].clientX, e.touches[0].clientY, e.target) }
    const tm = (e: TouchEvent) => { if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY, e) }
    const te = (e: TouchEvent) => { const touch = e.changedTouches[0]; up(touch.clientX, touch.clientY) }
    const md = (e: MouseEvent) => down(e.clientX, e.clientY, e.target)
    const mm = (e: MouseEvent) => move(e.clientX, e.clientY, e)
    const mu = (e: MouseEvent) => up(e.clientX, e.clientY)

    el.addEventListener('touchstart', ts, { passive: true })
    el.addEventListener('touchmove', tm, { passive: false })
    el.addEventListener('touchend', te)
    el.addEventListener('mousedown', md)
    window.addEventListener('mousemove', mm)
    window.addEventListener('mouseup', mu)
    return () => {
      el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); el.removeEventListener('touchend', te)
      el.removeEventListener('mousedown', md); window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu)
    }
  }, [tasks, openTask, saveTask])

  if (!active) {
    const firstBoard = async () => {
      const p: Project = {
        id: uid(), name: lang === 'ar' ? 'خطتي' : 'My plan', emoji: 'folder', color: 'var(--accent)', description: '', archived: false,
        createdAt: new Date().toISOString(),
        columns: [{ id: 'todo', title: t('todo'), status: 'todo' }, { id: 'doing', title: t('doing'), status: 'doing' }, { id: 'done', title: t('done'), status: 'done' }]
      }
      await saveProject(p); setBoardProject(p.id)
    }
    return (
      <div>
        <EmptyState
          icon="boards"
          title={lang === 'ar' ? 'لسه مفيش لوحة' : 'No board yet'}
          hint={lang === 'ar' ? 'اللوحة بتقسّم شغلك لأعمدة، وتسحب المهمة من عمود للتاني.' : 'A board splits work into columns you drag tasks across.'}
          action={lang === 'ar' ? 'اعمل أول لوحة' : 'Create a board'}
          onAction={firstBoard} />
      </div>
    )
  }

  const addColumn = async () => {
    const name = window.prompt(lang === 'ar' ? 'اسم العمود' : 'Column name')
    if (!name) return
    const p: Project = { ...active, columns: [...active.columns, { id: uid(), title: name, status: 'todo' }] }
    await saveProject(p)
  }

  return (
    <div>
      <div className="hello" style={{ marginBottom: 10 }}>
        <h1>{t('boards')}</h1>
        <p>{active.emoji} {active.name} · {tasks.filter(x => x.projectId === active.id).length} {t('tasks')}</p>
      </div>

      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 10 }}>
        {projects.filter(p => !p.archived).map(p => (
          <button key={p.id} className={'chip' + (p.id === active.id ? ' on' : '')} onClick={() => setBoardProject(p.id)}>{p.emoji} {p.name}</button>
        ))}
        <button className="chip" onClick={async () => {
          const name = window.prompt(lang === 'ar' ? 'اسم المشروع' : 'Project name')
          if (!name) return
          const p: Project = {
            id: uid(), name, emoji: 'folder', color: 'var(--accent)', description: '', archived: false, createdAt: new Date().toISOString(),
            columns: [{ id: 'todo', title: t('todo'), status: 'todo' }, { id: 'doing', title: t('doing'), status: 'doing' }, { id: 'done', title: t('done'), status: 'done' }]
          }
          await saveProject(p); setBoardProject(p.id)
        }}>+ {t('newProject')}</button>
      </div>

      <div className="board-scroll" ref={scrollRef}>
        {cols.map(c => (
          <div key={c.id} data-col={c.status} className="col" style={{ outline: drag?.over === c.status ? '2px solid var(--accent)' : 'none' }}>
            <h4>{c.title}<span>{(byCol[c.status] ?? []).length}</span></h4>
            {(byCol[c.status] ?? []).map(x => (
              <div key={x.id} data-card={x.id} className={'kcard' + (drag?.id === x.id ? ' dragging' : '')}>
                <div className="t">{x.title}</div>
                <div className="meta" style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 6 }}>
                  {x.dueAt && <span className="pill">{fmtDate(x.dueAt, lang)}</span>}
                  {x.estimateMin ? <span className="pill">{x.estimateMin} {t('minutes')}</span> : null}
                  {x.subtasks.length > 0 && <span className="pill">{x.subtasks.filter(s => s.done).length}/{x.subtasks.length}</span>}
                </div>
              </div>
            ))}
            <button className="btn sm block" style={{ marginTop: 4 }}
              onClick={async () => { const task = await createTask({ title: lang === 'ar' ? 'مهمة جديدة' : 'New task', projectId: active.id, status: c.status }); openTask(task.id) }}>
              + {t('add')}
            </button>
          </div>
        ))}
        <div className="col" style={{ flexBasis: '40%', maxWidth: '40%' }}>
          <button className="btn sm block" onClick={addColumn}>+ {t('addColumn')}</button>
        </div>
      </div>

      {drag && (
        <div className="ghost-card kcard" style={{ left: drag.x - 80, top: drag.y - 30, width: 170 }}>
          <div className="t">{tasks.find(x => x.id === drag.id)?.title}</div>
        </div>
      )}

      <button className="btn primary block" style={{ marginTop: 14 }} onClick={() => setNewTask(true)}>+ {t('newTask')}</button>
    </div>
  )
}

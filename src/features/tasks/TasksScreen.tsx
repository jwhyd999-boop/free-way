import { Fragment, useMemo, useState } from 'react'
import { Icon } from '../../design/icons'
import { Card, Chip, Empty, IconBtn, ScreenHead, cn } from '../../design/primitives'
import { useProjects, useTasks } from '../../data/live'
import { setTaskStatus } from '../../data/repo'
import {
  FILTERS,
  PRIORITY_LABEL,
  dueLabel,
  filterTasks,
  groupTasks,
  subtaskProgress,
  taskCounts,
  type TaskFilter
} from './selectors'
import TaskEditor from './TaskEditor'
import './tasks.css'

export default function TasksScreen() {
  const tasks = useTasks()
  const projects = useProjects()
  const [filter, setFilter] = useState<TaskFilter>('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  const now = useMemo(() => new Date(), [])
  const list = useMemo(() => filterTasks(tasks ?? [], filter, now, query), [tasks, filter, query, now])
  const groups = useMemo(() => groupTasks(list, now), [list, now])
  const counts = useMemo(() => taskCounts(tasks ?? [], now), [tasks, now])
  const editing = openId ? (tasks ?? []).find(t => t.id === openId) ?? null : null
  const projectName = (id?: string) => (id ? projects?.find(p => p.id === id)?.name : undefined)

  return (
    <div className="fw-tasks">
      <ScreenHead
        brand={undefined}
        kicker="FREE WAY"
        title="المهام"
        trail={
          <IconBtn label="فلتر" onClick={() => setFilter('all')}>
            <Icon.filter size={18} />
          </IconBtn>
        }
      />
      <p className="fw-meta fw-tasks__sub">
        {counts.total === 0 ? 'مفيش مهام لسه' : `${counts.total} مهمة · ${counts.open} محتاجة منك`}
      </p>

      <div className="fw-search">
        <Icon.search size={16} />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="ابحث في المهام…"
          aria-label="بحث في المهام"
        />
      </div>

      <div className="fw-chips">
        {FILTERS.map(f => (
          <Chip key={f.key} tone={filter === f.key ? 'gold' : 'plain'} onClick={() => setFilter(f.key)}>
            {f.label}
          </Chip>
        ))}
      </div>

      {tasks === undefined ? (
        <Card>
          <span className="fw-meta">بجيب مهامك…</span>
        </Card>
      ) : groups.length === 0 ? (
        <Empty
          icon={<Icon.done size={22} />}
          title={filter === 'all' && !query ? 'مفيش مهام' : 'مفيش نتائج'}
          sub={
            filter === 'all' && !query
              ? 'ضيف أول مهمة من الزرار الدهبي تحت.'
              : 'جرّب فلتر تاني أو كلمة بحث تانية.'
          }
        />
      ) : (
        <Card className="fw-tlist">
          {groups.map(g => (
            <Fragment key={g.key}>
              <div className="fw-tgroup">
                <span>{g.label}</span>
                {g.tasks.length > 1 && <span className="fw-tgroup__n">{g.tasks.length}</span>}
              </div>
              {g.tasks.map(t => {
                const done = t.status === 'done'
                const due = dueLabel(t, now)
                const overdue = due.startsWith('متأخر') || due === 'امبارح'
                return (
                  <div key={t.id} className={cn('fw-trow', done && 'is-done')}>
                    <button
                      type="button"
                      className={cn('fw-check', done && 'on')}
                      aria-label={done ? `إرجاع ${t.title}` : `خلّص ${t.title}`}
                      aria-pressed={done}
                      onClick={() => void setTaskStatus(t.id, done ? 'todo' : 'done')}
                    >
                      {done && <Icon.check size={13} />}
                    </button>
                    <button type="button" className="fw-trow__tx" onClick={() => setOpenId(t.id)}>
                      <span className="fw-trow__tt">{t.title}</span>
                      <span className="fw-trow__tm">
                        {due && <span className={overdue ? 'is-late' : undefined}>{due}</span>}
                        {due && <span className="fw-dot" />}
                        <span>{PRIORITY_LABEL[t.priority]}</span>
                        {t.projectId && projectName(t.projectId) && (
                          <>
                            <span className="fw-dot" />
                            <span>{projectName(t.projectId)}</span>
                          </>
                        )}
                        {subtaskProgress(t) && (
                          <>
                            <span className="fw-dot" />
                            <span>{subtaskProgress(t)}</span>
                          </>
                        )}
                      </span>
                    </button>
                    {(t.priority === 'critical' || t.priority === 'high') && (
                      <span className="fw-trow__pri" aria-hidden="true" />
                    )}
                  </div>
                )
              })}
            </Fragment>
          ))}
        </Card>
      )}

      {editing && <TaskEditor task={editing} projects={projects ?? []} onClose={() => setOpenId(null)} />}
    </div>
  )
}

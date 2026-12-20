import { Fragment, useMemo, useState } from 'react'
import { Icon } from '../../design/icons'
import { Btn, Card, Chip, Empty, IconBtn, ScreenHead, cn } from '../../design/primitives'
import { useProjects, useTasks } from '../../data/live'
import { useToast } from '../../app/toast'
import { removeMany, restoreTasks, setManyStatus, setTaskStatus, updateTask } from '../../data/repo'
import { ymd, type Task } from '../../core'
import {
  FILTERS,
  PRIORITY_LABEL,
  RECURRENCE_LABEL,
  dueLabel,
  filterTasks,
  groupTasks,
  blockedLabel,
  shiftReminder,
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
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const push = useToast(s => s.push)

  // fresh on every render, so a screen left open past midnight re-buckets
  const now = new Date()
  const list = filterTasks(tasks ?? [], filter, now, query)
  const groups = groupTasks(list, now)
  const counts = taskCounts(tasks ?? [], now)
  // picks only ever act on tasks that still exist
  const pickedLive = picked.filter(id => (tasks ?? []).some(t => t.id === id))
  const editing = openId ? (tasks ?? []).find(t => t.id === openId) ?? null : null
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
  const endPicking = () => {
    setPicking(false)
    setPicked([])
  }
  const tomorrow = () => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return ymd(d)
  }
  const projectName = (id?: string) => (id ? projects?.find(p => p.id === id)?.name : undefined)

  return (
    <div className="fw-tasks">
      <ScreenHead
        brand={undefined}
        kicker="FREE WAY"
        title="المهام"
        trail={
          <div className="fw-inline">
            <IconBtn label={picking ? 'خلّصت التحديد' : 'تحديد'} onClick={() => (picking ? endPicking() : setPicking(true))}>
              {picking ? <Icon.close size={18} /> : <Icon.done size={18} />}
            </IconBtn>
            <IconBtn
              label="صفّي الفلتر والبحث"
              onClick={() => {
                setFilter('all')
                setQuery('')
              }}
            >
              <Icon.filter size={18} />
            </IconBtn>
          </div>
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
                  <div key={t.id} className={cn('fw-trow', done && 'is-done', picked.includes(t.id) && 'is-picked')}>
                    {picking ? (
                      <button
                        type="button"
                        className={cn('fw-check', picked.includes(t.id) && 'on')}
                        aria-label={`حدد ${t.title}`}
                        aria-pressed={picked.includes(t.id)}
                        onClick={() => toggle(t.id)}
                      >
                        {picked.includes(t.id) && <Icon.check size={13} />}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={cn('fw-check', done && 'on')}
                        aria-label={done ? `إرجاع ${t.title}` : `خلّص ${t.title}`}
                        aria-pressed={done}
                        onClick={() => void setTaskStatus(t.id, done ? 'todo' : 'done')}
                      >
                        {done && <Icon.check size={13} />}
                      </button>
                    )}
                    <button
                      type="button"
                      className="fw-trow__tx"
                      onClick={() => (picking ? toggle(t.id) : setOpenId(t.id))}
                    >
                      <span className="fw-trow__tt">{t.title}</span>
                      <span className="fw-trow__tm">
                        {due && <span className={overdue ? 'is-late' : undefined}>{due}</span>}
                        {due && <span className="fw-dot" />}
                        <span>{PRIORITY_LABEL[t.priority]}</span>
                        {t.recurrence && t.recurrence.freq !== 'custom' && (
                          <>
                            <span className="fw-dot" />
                            <span>{RECURRENCE_LABEL[t.recurrence.freq]}</span>
                          </>
                        )}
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
                        {!done && blockedLabel(t, tasks ?? []) && (
                          <>
                            <span className="fw-dot" />
                            <span className="is-blocked">{blockedLabel(t, tasks ?? [])}</span>
                          </>
                        )}
                        {t.reminderAt && !done && (
                          <>
                            <span className="fw-dot" />
                            <span>منبّه</span>
                          </>
                        )}
                      </span>
                    </button>
                  </div>
                )
              })}
            </Fragment>
          ))}
        </Card>
      )}

      {picking && (
        <div className="fw-bulk" role="toolbar" aria-label="إجراءات على المحدد">
          <span className="fw-bulk__n fw-num">{pickedLive.length} محددة</span>
          <Btn kind="plain" onClick={() => setPicked(list.map(t => t.id))}>
            حدد الكل
          </Btn>
          <Btn
            kind="primary"
            disabled={pickedLive.length === 0}
            onClick={async () => {
              await setManyStatus(pickedLive, 'done')
              endPicking()
            }}
          >
            خلّص
          </Btn>
          <Btn
            kind="plain"
            disabled={pickedLive.length === 0}
            onClick={async () => {
              // the reminder moves with the due date, keeping its distance
              const day = tomorrow()
              for (const t of (tasks ?? []).filter(x => pickedLive.includes(x.id))) {
                const [y, m, d] = day.split('-').map(Number)
                const prev = t.dueAt ? new Date(t.dueAt) : null
                const dueAt = new Date(
                  y,
                  m - 1,
                  d,
                  prev ? prev.getHours() : 23,
                  prev ? prev.getMinutes() : 59,
                  0,
                  0
                ).toISOString()
                await updateTask(t.id, {
                  dueAt,
                  reminderAt: shiftReminder(t.dueAt, dueAt, t.reminderAt),
                  postponeCount: (t.postponeCount ?? 0) + 1
                })
              }
              endPicking()
            }}
          >
            لبكرة
          </Btn>
          <Btn
            kind="plain"
            disabled={pickedLive.length === 0}
            onClick={async () => {
              const removed: Task[] = await removeMany(pickedLive)
              endPicking()
              push(`اتمسح ${removed.length}`, { label: 'تراجع', run: () => void restoreTasks(removed) })
            }}
          >
            امسح
          </Btn>
        </div>
      )}

      {editing && (
        <TaskEditor
          task={editing}
          projects={projects ?? []}
          others={(tasks ?? []).filter(t => t.id !== editing.id)}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  )
}

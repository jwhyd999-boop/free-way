import { useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import { Icon } from '../../design/icons'
import { Btn, Card, Chip, Empty, Glass, IconBtn, ScreenHead, Sheet, cn } from '../../design/primitives'
import { useProjects, useTasks } from '../../data/live'
import { createBoard, setTaskStatus } from '../../data/repo'
import type { Project, Task } from '../../core'
import { DEFAULT_COLUMNS, boardProgress, cardsOf, columnsOf, overLimit, type BoardColumn } from './selectors'
import './boards.css'

function CardBody({ task, now }: { task: Task; now: Date }) {
  const due = task.dueAt ? new Date(task.dueAt) : null
  const late = due ? due.getTime() < now.getTime() && task.status !== 'done' : false
  return (
    <>
      <span className="fw-bcard__t">{task.title}</span>
      <span className="fw-bcard__m">
        {due && (
          <span className={late ? 'is-late' : undefined}>
            {due.getDate()}/{due.getMonth() + 1}
          </span>
        )}
        {task.tags.slice(0, 1).map(tag => (
          <span className="fw-bcard__tag" key={tag}>
            {tag}
          </span>
        ))}
        {task.priority === 'high' || task.priority === 'critical' ? <span className="fw-bcard__pri" /> : null}
      </span>
    </>
  )
}

function DraggableCard({ task, now }: { task: Task; now: Date }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id })
  return (
    <div
      ref={setNodeRef}
      className={cn('fw-bcard', isDragging && 'is-dragging')}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      {...listeners}
      {...attributes}
    >
      <CardBody task={task} now={now} />
    </div>
  )
}

function Column({
  column,
  cards,
  now,
  projectName
}: {
  column: BoardColumn
  cards: Task[]
  now: Date
  projectName: string
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id })
  const over = overLimit(column, cards)

  return (
    <div ref={setNodeRef} className={cn('fw-bcol', isOver && 'is-over')} aria-label={`${projectName} ${column.title}`}>
      <div className="fw-bcol__h">
        <span className="fw-bcol__t">{column.title}</span>
        <span className={cn('fw-bcol__n', over && 'is-over')}>
          {cards.length}
          {column.limit !== undefined ? `/${column.limit}` : ''}
        </span>
      </div>
      <div className="fw-bcol__body">
        {cards.map(t => (
          <DraggableCard key={t.id} task={t} now={now} />
        ))}
        <div className={cn('fw-bcol__drop', cards.length === 0 && 'is-idle')}>اسحب كارت هنا</div>
      </div>
    </div>
  )
}

export default function BoardsScreen() {
  const projects = useProjects()
  const tasks = useTasks()
  const now = useMemo(() => new Date(), [])

  const [boardId, setBoardId] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [newBoard, setNewBoard] = useState(false)
  const [name, setName] = useState('')

  const boards = projects ?? []
  const board: Project | undefined = boards.find(b => b.id === boardId) ?? boards[0]
  const columns = useMemo(() => columnsOf(board), [board])
  const progress = useMemo(() => (board ? boardProgress(board.id, tasks ?? []) : { done: 0, total: 0, pct: 0 }), [board, tasks])

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const onDragStart = (e: DragStartEvent) => setDragging(String(e.active.id))
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null)
    const over = e.over?.id
    if (!over) return
    const column = columns.find(c => c.id === String(over))
    if (!column) return
    void setTaskStatus(String(e.active.id), column.status)
  }

  const active = dragging ? (tasks ?? []).find(t => t.id === dragging) : undefined

  if (boards.length === 0) {
    return (
      <div className="fw-boards">
        <ScreenHead kicker="FREE WAY" title="البورد" trail={<IconBtn label="بورد جديد" onClick={() => setNewBoard(true)}><Icon.plus size={18} /></IconBtn>} />
        <Card>
          <Empty
            icon={<Icon.boards size={22} />}
            title="مفيش بورد لسه"
            sub="البورد بيجمع مهامك في أعمدة: لازم، شغال، خلص. اسحب الكارت من عمود لعمود."
            action={
              <Btn kind="primary" onClick={() => setNewBoard(true)}>
                اعمل بورد
              </Btn>
            }
          />
        </Card>
        <NewBoardSheet open={newBoard} onClose={() => setNewBoard(false)} name={name} setName={setName} />
      </div>
    )
  }

  return (
    <div className="fw-boards">
      <ScreenHead
        kicker="FREE WAY"
        title={board?.name ?? 'البورد'}
        trail={
          <IconBtn label="بورد جديد" onClick={() => setNewBoard(true)}>
            <Icon.plus size={18} />
          </IconBtn>
        }
      />

      {boards.length > 1 && (
        <div className="fw-chips">
          {boards.map(b => (
            <Chip key={b.id} tone={b.id === board?.id ? 'gold' : 'plain'} onClick={() => setBoardId(b.id)}>
              {b.name}
            </Chip>
          ))}
        </div>
      )}

      <Glass className="fw-bprog">
        <div className="fw-bprog__top">
          <span className="fw-bprog__k">تقدم البورد</span>
          <span className="fw-bprog__v fw-num">
            {progress.done} من {progress.total}
          </span>
        </div>
        <div className="fw-bprog__track">
          <span className="fw-bprog__fill" style={{ width: `${progress.pct}%` }} />
        </div>
      </Glass>

      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div className="fw-brow">
          {columns.map(col => (
            <Column
              key={col.id}
              column={col}
              cards={board ? cardsOf(board.id, tasks ?? [], col.status) : []}
              now={now}
              projectName={board?.name ?? ''}
            />
          ))}
        </div>
        <DragOverlay>
          {active ? (
            <div className="fw-bcard is-overlay">
              <CardBody task={active} now={now} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <NewBoardSheet open={newBoard} onClose={() => setNewBoard(false)} name={name} setName={setName} />
    </div>
  )
}

function NewBoardSheet({
  open,
  onClose,
  name,
  setName
}: {
  open: boolean
  onClose: () => void
  name: string
  setName: (v: string) => void
}) {
  const [saving, setSaving] = useState(false)
  return (
    <Sheet open={open} onClose={onClose} title="بورد جديد">
      <input
        className="fw-input"
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="اسم البورد"
        aria-label="اسم البورد"
        autoFocus
      />
      <p className="fw-meta" style={{ margin: 'var(--fw-s2) 0 var(--fw-s4)' }}>
        هيبدأ بثلاث أعمدة: لازم، شغال، خلص. تقدر تسحب أي كارت بينهم.
      </p>
      <div className="fw-inline">
        <Btn
          kind="primary"
          disabled={!name.trim() || saving}
          onClick={async () => {
            if (!name.trim() || saving) return
            setSaving(true)
            try {
              await createBoard(name.trim(), DEFAULT_COLUMNS)
              setName('')
              onClose()
            } finally {
              setSaving(false)
            }
          }}
        >
          اعمل البورد
        </Btn>
        <Btn kind="plain" onClick={onClose}>
          إلغاء
        </Btn>
      </div>
    </Sheet>
  )
}

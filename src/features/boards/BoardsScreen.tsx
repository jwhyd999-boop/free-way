import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import { Icon } from '../../design/icons'
import { longDateTime, uid, type BoardActivity } from '../../core'
import { Btn, Card, Chip, Empty, Glass, IconBtn, ScreenHead, Sheet, cn } from '../../design/primitives'
import { useProjects, useSettings, useTasks } from '../../data/live'
import { useToast } from '../../app/toast'
import { boardActivity, createBoard, createTask, moveCard, saveBoard, saveSettings } from '../../data/repo'
import TaskEditor from '../tasks/TaskEditor'
import type { Project, Task } from '../../core'
import {
  BOARD_TEMPLATES,
  DEFAULT_COLUMNS,
  STATUS_TITLE,
  activityText,
  boardProgress,
  boardTemplatesOf,
  cardsOf,
  columnsOf,
  hiddenCards,
  insertBefore,
  overLimit,
  type BoardColumn
} from './selectors'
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

function DraggableCard({ task, now, onOpen }: { task: Task; now: Date; onOpen: (t: Task) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id })
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: `card:${task.id}` })
  return (
    <div
      ref={node => {
        setNodeRef(node)
        setDropRef(node)
      }}
      className={cn('fw-bcard', isDragging && 'is-dragging', isOver && !isDragging && 'is-over')}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      onClick={() => onOpen(task)}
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
  projectName,
  onOpen,
  onAdd
}: {
  column: BoardColumn
  cards: Task[]
  now: Date
  projectName: string
  onOpen: (t: Task) => void
  onAdd: (column: BoardColumn) => void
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
          <DraggableCard key={t.id} task={t} now={now} onOpen={onOpen} />
        ))}
        <button
          type="button"
          className={cn('fw-bcol__drop', cards.length === 0 && 'is-idle')}
          onClick={() => onAdd(column)}
          aria-label={`كارت جديد في ${column.title}`}
        >
          + كارت جديد
        </button>
      </div>
    </div>
  )
}

/**
 * A card under the pointer wins over the column that holds it. Without this the
 * column swallows every drop, so a card could only ever go to the end.
 */
const preferCard: CollisionDetection = args => {
  const under = pointerWithin(args)
  const self = `card:${String(args.active.id)}`
  const card = under.find(c => String(c.id).startsWith('card:') && String(c.id) !== self)
  if (card) return [card]
  const boxes = rectIntersection(args)
  return boxes.length ? boxes : closestCenter(args)
}

export default function BoardsScreen() {
  const projects = useProjects()
  const tasks = useTasks()
  const now = useMemo(() => new Date(), [])

  const [boardId, setBoardId] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const [newBoard, setNewBoard] = useState(false)
  const [editCols, setEditCols] = useState(false)
  const [name, setName] = useState('')
  const [tplId, setTplId] = useState(BOARD_TEMPLATES[0].id)
  const [showLog, setShowLog] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const boards = projects ?? []
  const board: Project | undefined = boards.find(b => b.id === boardId) ?? boards[0]
  const columns = useMemo(() => columnsOf(board), [board])
  const progress = useMemo(() => (board ? boardProgress(board.id, tasks ?? []) : { done: 0, total: 0, pct: 0 }), [board, tasks])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  )
  const editing = editingId ? (tasks ?? []).find(t => t.id === editingId) ?? null : null
  const hidden = board ? hiddenCards(board.id, tasks ?? [], columns) : []
  const addCard = async (column: BoardColumn) => {
    if (!board) return
    const task = await createTask({ title: 'كارت جديد', projectId: board.id, status: column.status })
    setEditingId(task.id)
  }

  const suppressClickUntil = useRef(0)
  const onDragStart = (e: DragStartEvent) => setDragging(String(e.active.id))
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null)
    // the click that ends a real drag must not also open the card
    if (Math.abs(e.delta.x) + Math.abs(e.delta.y) > 6) suppressClickUntil.current = Date.now() + 250
    const overId = e.over?.id ? String(e.over.id) : ''
    const draggedId = String(e.active.id)
    if (!overId || !board) return

    // dropped on another card: land right above it, in that card's column
    if (overId.startsWith('card:')) {
      const targetId = overId.slice('card:'.length)
      if (targetId === draggedId) return
      const target = (tasks ?? []).find(t => t.id === targetId)
      if (!target) return
      const ids = cardsOf(board.id, tasks ?? [], target.status).map(t => t.id)
      void moveCard(draggedId, target.status, insertBefore(ids, draggedId, targetId))
      return
    }

    // dropped on the column itself: the end of that column
    const column = columns.find(c => c.id === overId)
    if (!column) return
    const ids = cardsOf(board.id, tasks ?? [], column.status).map(t => t.id)
    void moveCard(draggedId, column.status, insertBefore(ids, draggedId, null))
  }

  const active = dragging ? (tasks ?? []).find(t => t.id === dragging) : undefined

  if (boards.length === 0) {
    return (
      <div className="fw-boards">
        <ScreenHead kicker="FREE WAY" title="البورد" trail={<IconBtn label="بورد جديد" onClick={() => setNewBoard(true)}><Icon.plusSolid size={18} /></IconBtn>} />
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
        <NewBoardSheet
          open={newBoard}
          onClose={() => setNewBoard(false)}
          name={name}
          setName={setName}
          tplId={tplId}
          setTplId={setTplId}
          onCreated={id => setBoardId(id)}
        />
      </div>
    )
  }

  return (
    <div className="fw-boards">
      <ScreenHead
        kicker="FREE WAY"
        title={board?.name ?? 'البورد'}
        trail={
          <div className="fw-inline">
            <IconBtn label="سجل البورد" onClick={() => setShowLog(true)}>
              <Icon.timer size={18} />
            </IconBtn>
            <IconBtn label="أعمدة البورد" onClick={() => setEditCols(true)}>
              <Icon.filter size={18} />
            </IconBtn>
            <IconBtn label="بورد جديد" onClick={() => setNewBoard(true)}>
              <Icon.plusSolid size={18} />
            </IconBtn>
          </div>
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

      {hidden.length > 0 && (
        <p className="fw-meta">
          فيه {hidden.length} كارت حالته مش موجودة في أعمدة البورد، فمش باين هنا. ضيف عمود بحالته من تعديل الأعمدة.
        </p>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={preferCard}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <div className="fw-brow">
          {columns.map(col => (
            <Column
              key={col.id}
              column={col}
              cards={board ? cardsOf(board.id, tasks ?? [], col.status) : []}
              now={now}
              projectName={board?.name ?? ''}
              onOpen={t => Date.now() > suppressClickUntil.current && setEditingId(t.id)}
              onAdd={column => void addCard(column)}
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

      <NewBoardSheet
        open={newBoard}
        onClose={() => setNewBoard(false)}
        name={name}
        setName={setName}
        tplId={tplId}
        setTplId={setTplId}
        onCreated={id => setBoardId(id)}
      />
      {editing && (
        <TaskEditor
          task={editing}
          projects={boards}
          others={(tasks ?? []).filter(t => t.id !== editing.id)}
          onClose={() => setEditingId(null)}
        />
      )}
      {board && <ColumnsSheet open={editCols} onClose={() => setEditCols(false)} board={board} columns={columns} />}
      {board && <ActivitySheet open={showLog} onClose={() => setShowLog(false)} board={board} />}
    </div>
  )
}

/** The board's columns: name them, pick which status each one holds, and order them. */
function ColumnsSheet({
  open,
  onClose,
  board,
  columns
}: {
  open: boolean
  onClose: () => void
  board: Project
  columns: BoardColumn[]
}) {
  const [cols, setCols] = useState<BoardColumn[]>(columns)
  const [saving, setSaving] = useState(false)
  const settings = useSettings()
  const push = useToast(st => st.push)

  // every open starts from what is actually on the board, not from the last
  // draft — but a live-query refresh mid-edit must not wipe the draft
  const [wasOpen, setWasOpen] = useState(false)
  useEffect(() => {
    if (open && !wasOpen) setCols(columns)
    setWasOpen(open)
  }, [open, wasOpen, columns])

  const patch = (id: string, next: Partial<BoardColumn>) =>
    setCols(list => list.map(c => (c.id === id ? { ...c, ...next } : c)))

  const move = (i: number, by: number) =>
    setCols(list => {
      const to = i + by
      if (to < 0 || to >= list.length) return list
      const copy = list.slice()
      const [item] = copy.splice(i, 1)
      copy.splice(to, 0, item)
      return copy
    })

  const ALL_STATUSES = ['inbox', 'todo', 'doing', 'waiting', 'done'] as const
  const freeStatus = ALL_STATUSES.find(st => !cols.some(c => c.status === st))
  const add = () => {
    if (!freeStatus) return
    setCols(list => [...list, { id: uid(), title: STATUS_TITLE[freeStatus], status: freeStatus }])
  }

  const remove = (id: string) => setCols(list => (list.length <= 1 ? list : list.filter(c => c.id !== id)))

  const dirty = JSON.stringify(cols) !== JSON.stringify(columns)
  const valid =
    cols.length > 0 &&
    cols.every(c => c.title.trim().length > 0) &&
    new Set(cols.map(c => c.status)).size === cols.length

  return (
    <Sheet open={open} onClose={onClose} title="أعمدة البورد">
      <p className="fw-meta" style={{ margin: '0 0 var(--fw-s3)' }}>
        كل عمود بيحمل حالة: الكارت اللي تسحبه على العمود بياخد حالته.
      </p>
      <div className="fw-coled">
        {cols.map((c, i) => (
          <div className="fw-coled__row" key={c.id}>
            <input
              className="fw-input fw-coled__name"
              value={c.title}
              onChange={e => patch(c.id, { title: e.target.value })}
              aria-label={`اسم العمود ${i + 1}`}
            />
            <div className="fw-chips fw-coled__status">
              {ALL_STATUSES.map(st => {
                const taken = st !== c.status && cols.some(x => x.status === st)
                return (
                  <Chip
                    key={st}
                    tone={c.status === st ? 'gold' : 'plain'}
                    onClick={() => {
                      if (!taken) patch(c.id, { status: st })
                    }}
                  >
                    {STATUS_TITLE[st]}
                    {taken ? ' · مستخدم' : ''}
                  </Chip>
                )
              })}
            </div>
            <label className="fw-meta">
              حد أقصى{' '}
              <input
                type="number"
                min={0}
                max={99}
                className="fw-input fw-input--sm"
                value={c.limit ?? ''}
                placeholder="بدون"
                aria-label={`الحد الأقصى لعمود ${c.title}`}
                onChange={e => {
                  const n = Math.floor(Number(e.target.value))
                  patch(c.id, { limit: e.target.value && n > 0 ? Math.min(99, n) : undefined })
                }}
              />
            </label>
            <div className="fw-inline fw-coled__acts">
              <button type="button" className="fw-coled__btn" aria-label="لأعلى" onClick={() => move(i, -1)} disabled={i === 0}>
                ↑
              </button>
              <button
                type="button"
                className="fw-coled__btn"
                aria-label="لتحت"
                onClick={() => move(i, 1)}
                disabled={i === cols.length - 1}
              >
                ↓
              </button>
              <button
                type="button"
                className="fw-coled__btn"
                aria-label={`امسح عمود ${c.title}`}
                onClick={() => remove(c.id)}
                disabled={cols.length <= 1}
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="fw-inline" style={{ marginTop: 'var(--fw-s3)' }}>
        <Btn kind="plain" onClick={add} disabled={!freeStatus}>
          {freeStatus ? 'عمود جديد' : 'كل الحالات مستخدمة'}
        </Btn>
        <Btn
          kind="plain"
          onClick={async () => {
            if (!settings) return
            const name = board.name.trim() || 'قالب'
            const tpl = { id: uid(), name, columns: cols.map(c => ({ ...c, title: c.title.trim() })) }
            const rest = (settings.boardTemplates ?? []).filter(t => t.name !== name)
            await saveSettings({ ...settings, boardTemplates: [...rest, tpl] })
            push(`اتحفظ قالب الأعمدة: ${name}`)
          }}
        >
          احفظ كقالب
        </Btn>
      </div>
      <div className="fw-inline" style={{ marginTop: 'var(--fw-s4)' }}>
        <Btn
          kind="primary"
          disabled={!dirty || !valid || saving}
          onClick={async () => {
            if (!dirty || !valid || saving) return
            setSaving(true)
            try {
              await saveBoard(board, { columns: cols.map(c => ({ ...c, title: c.title.trim() })) })
              onClose()
            } finally {
              setSaving(false)
            }
          }}
        >
          احفظ الأعمدة
        </Btn>
        <Btn kind="plain" onClick={onClose}>
          إلغاء
        </Btn>
      </div>
    </Sheet>
  )
}

function NewBoardSheet({
  open,
  onClose,
  name,
  setName,
  tplId,
  setTplId,
  onCreated
}: {
  open: boolean
  onClose: () => void
  name: string
  setName: (v: string) => void
  tplId: string
  setTplId: (v: string) => void
  onCreated: (id: string) => void
}) {
  const [saving, setSaving] = useState(false)
  const settings = useSettings()
  const templates = boardTemplatesOf(settings?.boardTemplates)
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
      <div className="fw-editor__row">
        <span className="fw-editor__k">يبدأ من</span>
        <div className="fw-chips">
          {templates.map(t => (
            <Chip key={t.id} tone={tplId === t.id ? 'gold' : 'plain'} onClick={() => setTplId(t.id)}>
              {t.name}
            </Chip>
          ))}
        </div>
      </div>
      <p className="fw-meta" style={{ margin: 'var(--fw-s2) 0 var(--fw-s4)' }}>
        {templates.find(t => t.id === tplId)?.columns.map(c => c.title).join(' · ')}
      </p>
      <div className="fw-inline">
        <Btn
          kind="primary"
          disabled={!name.trim() || saving}
          onClick={async () => {
            if (!name.trim() || saving) return
            setSaving(true)
            try {
              const cols = templates.find(t => t.id === tplId)?.columns ?? DEFAULT_COLUMNS
              const board = await createBoard(
                name.trim(),
                cols.map(c => ({ ...c, id: uid() }))
              )
              setName('')
              onCreated(board.id)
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

/** What happened on this board: moves, completions, and changes to the board itself. */
function ActivitySheet({ open, onClose, board }: { open: boolean; onClose: () => void; board: Project }) {
  const [rows, setRows] = useState<BoardActivity[]>([])
  useEffect(() => {
    if (!open) return
    let alive = true
    setRows([])
    void boardActivity(board.id).then(rows => alive && setRows(rows))
    return () => {
      alive = false
    }
  }, [open, board.id])
  return (
    <Sheet open={open} onClose={onClose} title="سجل البورد">
      {rows.length === 0 ? (
        <p className="fw-meta">مفيش حركة لسه على البورد ده.</p>
      ) : (
        <div className="fw-revs">
          {rows.map(r => (
            <div className="fw-rev" key={r.id}>
              <span className="fw-rev__when">{longDateTime(r.at)}</span>
              <span className="fw-rev__t">{activityText(r)}</span>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { createPortal } from 'react-dom'
import { Icon } from '../../design/icons'
import { useEvents, useHabits, useMoney, useNotes, useProjects, useTasks } from '../../data/live'
import { createNote } from '../../data/repo'
import { useUi } from '../../app/ui'
import {
  COMMANDS,
  KIND_LABEL,
  RECENT_KEY,
  buildDocs,
  loadRecent,
  pushRecent,
  searchDocs,
  type Doc
} from './selectors'
import './palette.css'

/** ⌘K / Ctrl-K, or the search button on Today. */
export default function Palette() {
  const open = useUi(s => s.palette)
  const openPalette = useUi(s => s.openPalette)
  const close = useUi(s => s.closePalette)
  const openQuickAdd = useUi(s => s.openQuickAdd)
  const openMoneySheet = useUi(s => s.openMoneySheet)

  const navigate = useNavigate()
  const tasks = useTasks()
  const notes = useNotes()
  const events = useEvents()
  const habits = useHabits()
  const money = useMoney()
  const projects = useProjects()

  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState<string[]>(() => loadRecent(localStorage.getItem(RECENT_KEY)))
  const input = useRef<HTMLInputElement>(null)

  const docs = useMemo(
    () => [
      ...COMMANDS,
      ...buildDocs({
        tasks,
        notes,
        events,
        habits,
        txns: money?.txns,
        projects,
        accounts: money?.accounts
      })
    ],
    [tasks, notes, events, habits, money, projects]
  )

  const results = useMemo(() => searchDocs(query, docs), [query, docs])
  const activeRow = Math.min(active, Math.max(0, results.length - 1))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (useUi.getState().palette) close()
        else openPalette()
        return
      }
      // escape closes wherever the focus is, not only inside the input
      if (e.key === 'Escape' && useUi.getState().palette) {
        e.preventDefault()
        close()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close, openPalette])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const id = window.setTimeout(() => input.current?.focus(), 30)
    return () => window.clearTimeout(id)
  }, [open])

  if (!open) return null

  const remember = (q: string) => {
    const next = pushRecent(recent, q)
    setRecent(next)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  }

  const run = async (doc: Doc) => {
    remember(query)
    close()
    if (doc.action === 'new-task') return openQuickAdd()
    if (doc.action === 'new-txn') return openMoneySheet()
    if (doc.action === 'new-note') {
      const page = await createNote()
      return navigate(`/notes/${page.id}`)
    }
    if (doc.to) navigate(doc.to)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive(a => Math.min(results.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(a => Math.max(0, a - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const hit = results[activeRow]
      if (hit) void run(hit)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      close()
    }
  }

  return createPortal(
    <div className="fw-pal" role="dialog" aria-modal="true" aria-label="بحث">
      <div className="fw-pal__scrim" onClick={close} />
      <div className="fw-pal__box">
        <div className="fw-pal__bar">
          <Icon.search size={17} />
          <input
            ref={input}
            value={query}
            onChange={e => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            placeholder="ابحث في كل حاجة، أو اكتب أمر…"
            aria-label="بحث عام"
          />
          <button type="button" className="fw-pal__esc" onClick={close} aria-label="اقفل البحث">
            esc
          </button>
        </div>

        {!query && recent.length > 0 && (
          <div className="fw-pal__recent">
            <span className="fw-pal__k">آخر بحث</span>
            <button
              type="button"
              className="fw-pal__chip"
              onClick={() => {
                setRecent([])
                localStorage.removeItem(RECENT_KEY)
              }}
            >
              امسح
            </button>
            {recent.map(r => (
              <button key={r} type="button" className="fw-pal__chip" onClick={() => setQuery(r)}>
                {r}
              </button>
            ))}
          </div>
        )}

        <div className="fw-pal__list" role="listbox" aria-label="النتايج">
          {results.length === 0 ? (
            <div className="fw-pal__empty">مفيش حاجة بالاسم ده. جرّب كلمة أقصر.</div>
          ) : (
            results.map((d, i) => (
              <button
                key={d.id}
                type="button"
                role="option"
                aria-selected={i === activeRow}
                className={`fw-pal__row${i === activeRow ? ' on' : ''}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => void run(d)}
              >
                <span className="fw-pal__kind">{KIND_LABEL[d.kind]}</span>
                <span className="fw-pal__t">
                  {d.title}
                  {d.sub && d.sub !== KIND_LABEL[d.kind] ? <small> · {d.sub}</small> : null}
                </span>
                {d.kind === 'command' && d.action && <span className="fw-pal__hint">↵</span>}
              </button>
            ))
          )}
        </div>

        <div className="fw-pal__foot">
          <span>↑↓ تنقّل</span>
          <span>↵ افتح</span>
          <span dir="ltr">⌘K / Ctrl K</span>
        </div>
      </div>
    </div>,
    document.body
  )
}

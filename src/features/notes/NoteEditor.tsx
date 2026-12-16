import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { Icon } from '../../design/icons'
import { IconBtn } from '../../design/primitives'
import { useNotes } from '../../data/live'
import { removeNote, restoreNote, updateNote } from '../../data/repo'
import { useToast } from '../../app/toast'
import { parseTags } from './selectors'
import './notes.css'

/** Autosave: the editor writes 700ms after the last keystroke, and once more on leave. */
const SAVE_MS = 700

export default function NoteEditor() {
  const { id } = useParams<{ id: string }>()
  const pages = useNotes()
  const navigate = useNavigate()
  const push = useToast(s => s.push)

  const page = useMemo(() => (pages ?? []).find(p => p.id === id), [pages, id])
  const [title, setTitle] = useState('')
  const [tags, setTags] = useState('')
  const [pinned, setPinned] = useState(false)
  const [ready, setReady] = useState(false)
  const timer = useRef<number | null>(null)
  const latest = useRef({ title: '', tags: '', html: '' })

  const flush = () => {
    if (!id) return
    const { title: t, tags: g, html } = latest.current
    void updateNote(id, { title: t, tags: parseTags(g), html })
  }

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: 'ابدأ الكتابة… العناوين بـ #، والقوائم بـ -' })
    ],
    content: '',
    onUpdate: ({ editor: ed }) => {
      latest.current.html = ed.getHTML()
      schedule()
    }
  })

  const schedule = () => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, SAVE_MS)
  }

  // fill the fields once the row arrives, then leave the editor alone
  useEffect(() => {
    if (!page || !editor || ready) return
    setTitle(page.title)
    setTags(page.tags.join('، '))
    setPinned(Boolean(page.pinned))
    latest.current = { title: page.title, tags: page.tags.join('، '), html: page.html ?? '' }
    editor.commands.setContent(page.html ?? '', { emitUpdate: false })
    setReady(true)
  }, [page, editor, ready])

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [])

  if (!page) {
    return (
      <div className="fw-note-editor">
        <div className="fw-note-editor__bar">
          <IconBtn label="رجوع" onClick={() => navigate('/notes')}>
            <Icon.close size={18} />
          </IconBtn>
        </div>
        <p className="fw-meta" style={{ padding: 'var(--fw-s5)' }}>
          الملاحظة مش موجودة. يمكن اتحذفت من جهاز تاني.
        </p>
      </div>
    )
  }

  const back = () => {
    if (timer.current) window.clearTimeout(timer.current)
    flush()
    navigate('/notes')
  }

  const drop = async () => {
    const copy = { ...page }
    await removeNote(page.id)
    navigate('/notes')
    push('اتحذفت الملاحظة', {
      label: 'تراجع',
      run: () => void restoreNote(copy)
    })
  }

  return (
    <div className="fw-note-editor">
      <div className="fw-note-editor__bar">
        <IconBtn label="رجوع" onClick={back}>
          <Icon.close size={18} />
        </IconBtn>
        <div className="fw-inline">
          <button
            type="button"
            className={`fw-note-editor__pin${pinned ? ' on' : ''}`}
            aria-pressed={pinned}
            aria-label="تثبيت الملاحظة"
            onClick={() => {
              setPinned(v => !v)
              latest.current.title = title
              latest.current.tags = tags
              void updateNote(page.id, { pinned: !pinned })
            }}
          >
            ★
          </button>
          <IconBtn label="احذف الملاحظة" onClick={() => void drop()}>
            <Icon.trash size={17} />
          </IconBtn>
        </div>
      </div>

      <input
        className="fw-note-editor__title"
        value={title}
        onChange={e => {
          setTitle(e.target.value)
          latest.current.title = e.target.value
          schedule()
        }}
        placeholder="عنوان الملاحظة"
        aria-label="عنوان الملاحظة"
      />

      <input
        className="fw-note-editor__tags"
        value={tags}
        onChange={e => {
          setTags(e.target.value)
          latest.current.tags = e.target.value
          schedule()
        }}
        placeholder="وسوم، مفصولة بفاصلة"
        aria-label="وسوم الملاحظة"
      />

      <div className="fw-prose">
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}

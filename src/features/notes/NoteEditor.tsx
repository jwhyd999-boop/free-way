import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { Icon } from '../../design/icons'
import { Chip, IconBtn, Sheet } from '../../design/primitives'
import { useNotes } from '../../data/live'
import { longDateTime, type Attachment, type NoteRevision } from '../../core'
import {
  addNoteFile,
  createNote,
  dropNoteFile,
  fileSize,
  moveNote,
  noteFiles,
  noteRevisions,
  openNoteFile,
  removeNote,
  restoreNote,
  restoreRevision,
  updateNote
} from '../../data/repo'
import { useToast } from '../../app/toast'
import { descendantIds, folders, isFolder, notePreview, noteText, noteTitle, notesOnly, parseTags } from './selectors'
import { backlinks, outgoing } from './links'
import { SwipeRow } from '../../design/swipe'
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
  const [readyId, setReadyId] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [revs, setRevs] = useState<NoteRevision[]>([])
  const [files, setFiles] = useState<Attachment[]>([])
  const picker = useRef<HTMLInputElement | null>(null)
  const latest = useRef({ title: '', tags: '', html: '' })
  const dropped = useRef(false)
  const loadedId = useRef('')

  const flush = () => {
    if (!id || dropped.current || loadedId.current !== id) return
    const { title: t, tags: g, html } = latest.current
    void updateNote(id, { title: t, tags: parseTags(g), html })
  }
  const flushRef = useRef(flush)
  flushRef.current = flush

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: 'ابدأ الكتابة… العناوين بـ #، والقوائم بـ -، واربط ملاحظة بـ [[عنوانها]]' })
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
    loadedId.current = page.id
    dropped.current = false
    editor.commands.setContent(page.html ?? '', { emitUpdate: false })
    setReady(true)
  }, [page, editor, ready])

  // leaving the screen (browser back, a tab switch) writes the last seconds
  // of typing instead of throwing them away with the pending timer
  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
      flushRef.current()
    }
  }, [])

  // moving to another note in the same screen has to load that note, not keep the last one
  useEffect(() => {
    if (id && readyId !== id) setReady(false)
  }, [id, readyId])

  useEffect(() => {
    if (page && ready) setReadyId(page.id)
  }, [page, ready])

  // the files of this note, reloaded when the note changes
  useEffect(() => {
    if (!id) return
    let alive = true
    void noteFiles(id).then(rows => alive && setFiles(rows))
    return () => {
      alive = false
    }
  }, [id])

  const all = useMemo(() => notesOnly(pages ?? []), [pages])
  const folderList = useMemo(() => folders(pages ?? []), [pages])
  const out = useMemo(() => (page ? outgoing(page, all) : []), [page, all])
  const back = useMemo(() => (page ? backlinks(page, all) : []), [page, all])

  if (!page) {
    return (
      <div className="fw-note-editor">
        <div className="fw-note-editor__bar">
          <IconBtn label="رجوع" onClick={() => navigate('/notes')}>
            <Icon.close size={18} />
          </IconBtn>
        </div>
        <p className="fw-meta" style={{ padding: 'var(--fw-s5)' }}>
          {pages === undefined ? 'بجيب الملاحظة…' : 'الملاحظة مش موجودة. يمكن اتحذفت من جهاز تاني.'}
        </p>
      </div>
    )
  }

  /** Puts a past version back in the database and in the editor that is open in front of you. */
  const applyRevision = async (r: NoteRevision) => {
    if (!page) return
    if (timer.current) window.clearTimeout(timer.current)
    await restoreRevision(page.id, r)
    setTitle(r.title)
    latest.current = { title: r.title, tags: latest.current.tags, html: r.html }
    editor?.commands.setContent(r.html, { emitUpdate: false })
    setShowHistory(false)
    push('رجعت النسخة دي، والنسخة الحالية اتحفظت في التاريخ', { label: 'تمام', run: () => undefined })
  }

  const open = (target: string) => {
    if (timer.current) window.clearTimeout(timer.current)
    flush()
    navigate(`/notes/${target}`)
  }

  const goBack = () => {
    if (timer.current) window.clearTimeout(timer.current)
    flush()
    navigate('/notes')
  }

  const drop = async () => {
    if (timer.current) window.clearTimeout(timer.current)
    dropped.current = true
    const copy = {
      ...page,
      title: latest.current.title,
      tags: parseTags(latest.current.tags),
      html: latest.current.html
    }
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
        <IconBtn label="رجوع" onClick={goBack}>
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
          <IconBtn
            label="نسخة من الملاحظة"
            onClick={() => {
              flush()
              void createNote({
                title: `${title.trim() || noteTitle(page)} (نسخة)`,
                html: latest.current.html,
                tags: parseTags(tags),
                parentId: page.parentId,
                icon: page.icon
              }).then(copy => navigate(`/notes/${copy.id}`))
            }}
          >
            <Icon.notes size={17} />
          </IconBtn>
          <IconBtn
            label="تاريخ الملاحظة"
            onClick={() => {
              void noteRevisions(page.id).then(list => {
                setRevs(list)
                setShowHistory(true)
              })
            }}
          >
            <Icon.timer size={17} />
          </IconBtn>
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

      {folderList.length > 0 && (
        <div className="fw-editor__row">
          <span className="fw-editor__k">الفولدر</span>
          <div className="fw-chips">
            <Chip tone={!page.parentId ? 'gold' : 'plain'} onClick={() => void moveNote(page.id, undefined)}>
              بدون
            </Chip>
            {folderList
              .filter(f => f.id !== page.id && !descendantIds(all, page.id).includes(f.id))
              .map(f => (
                <Chip
                  key={f.id}
                  tone={page.parentId === f.id ? 'gold' : 'plain'}
                  onClick={() => void moveNote(page.id, f.id)}
                >
                  {noteTitle(f)}
                </Chip>
              ))}
          </div>
        </div>
      )}

      <div className="fw-prose">
        <EditorContent editor={editor} />
      </div>
      <p className="fw-meta">
        {(() => {
          const text = noteText(page.html ?? '')
          const words = text ? text.split(/\s+/).length : 0
          return `${words} كلمة · ${text.length} حرف`
        })()}
      </p>

      <div className="fw-files">
        {files.map(f => (
          <SwipeRow
            key={f.id}
            label="اسحب أكتر للحذف"
            onDelete={() => {
              void dropNoteFile(f).then(() => setFiles(list => list.filter(x => x.id !== f.id)))
            }}
          >
            <button type="button" className="fw-file" onClick={() => void openNoteFile(f)}>
              <Icon.download size={16} />
              <span className="fw-file__n">{f.name}</span>
              <span className="fw-file__s">{fileSize(f.size)}</span>
            </button>
          </SwipeRow>
        ))}
        <button type="button" className="fw-file fw-file--add" onClick={() => picker.current?.click()}>
          <Icon.plus size={16} />
          <span className="fw-file__n">أضف ملف للملاحظة</span>
        </button>
        <input
          ref={picker}
          type="file"
          className="fw-file__input"
          aria-label="اختر ملف للملاحظة"
          onChange={e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file || !page) return
            void addNoteFile(page.id, file).then(async () => setFiles(await noteFiles(page.id)))
          }}
        />
      </div>

      <Sheet open={showHistory} onClose={() => setShowHistory(false)} title="تاريخ الملاحظة">
        {revs.length === 0 ? (
          <p className="fw-meta">مفيش نسخ قديمة لسه. كل تعديل بيحفظ اللي قبله.</p>
        ) : (
          <div className="fw-revs">
            {revs.map(r => (
              <button
                type="button"
                className="fw-rev"
                key={r.id}
                onClick={() => void applyRevision(r)}
              >
                <span className="fw-rev__when">{longDateTime(r.at)}</span>
                <span className="fw-rev__t">{r.title || 'بدون عنوان'}</span>
                <span className="fw-rev__p">{notePreview(r.html, 60) || 'فاضية'}</span>
              </button>
            ))}
          </div>
        )}
      </Sheet>

      {(out.length > 0 || back.length > 0) && (
        <div className="fw-links">
          {out.length > 0 && (
            <>
              <span className="fw-links__k">بيوصل لـ</span>
              <div className="fw-chips">
                {out.map(l => (
                  <Chip
                    key={l.title}
                    tone={l.resolved ? 'gold' : 'plain'}
                    onClick={
                      l.resolved
                        ? () => open(l.id)
                        : () => {
                            flush()
                            void createNote({ title: l.title, parentId: page.parentId }).then(created =>
                              navigate(`/notes/${created.id}`)
                            )
                          }
                    }
                  >
                    {l.resolved ? l.title : `${l.title} · اعملها`}
                  </Chip>
                ))}
              </div>
            </>
          )}
          {back.length > 0 && (
            <>
              <span className="fw-links__k">متربط من</span>
              <div className="fw-chips">
                {back.map(p => (
                  <Chip key={p.id} tone="gold" onClick={() => open(p.id)}>
                    {noteTitle(p)}
                  </Chip>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../design/icons'
import { Card, Chip, Empty, IconBtn, ScreenHead } from '../../design/primitives'
import { useNotes } from '../../data/live'
import { createFolder, createNote, moveNote, removeNote, restoreNote, updateNote } from '../../data/repo'
import { useToast } from '../../app/toast'
import { Sheet } from '../../design/primitives'
import { SwipeRow } from '../../design/swipe'
import {
  allTags,
  childrenOf,
  filterNotes,
  folderPath,
  isFolder,
  notePreview,
  noteTitle,
  notesOnly,
  sortNotes
} from './selectors'
import './notes.css'

export default function NotesScreen() {
  const pages = useNotes()
  const navigate = useNavigate()
  const push = useToast(st => st.push)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | undefined>(undefined)
  const [folderId, setFolderId] = useState<string | undefined>(undefined)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState('')

  const notes = useMemo(() => notesOnly(pages ?? []), [pages])
  const tags = useMemo(() => {
    const top = allTags(notes).slice(0, 8)
    // the active tag stays visible even when it falls out of the top eight
    return tag && !top.includes(tag) ? [...top, tag] : top
  }, [notes, tag])
  const searching = query.trim() !== '' || Boolean(tag)
  const path = useMemo(() => folderPath(notes, folderId), [notes, folderId])
  const here = path[path.length - 1]

  // the folder we are standing in was deleted (here or on another device)
  useEffect(() => {
    if (pages !== undefined && folderId && path.length === 0) setFolderId(undefined)
  }, [pages, folderId, path.length])

  // a search looks everywhere, not only inside the folder you happen to be in
  const list = useMemo(() => {
    if (searching) return sortNotes(filterNotes(notes, query, tag))
    const inside = childrenOf(notes, folderId)
    return [...inside.filter(isFolder), ...sortNotes(inside.filter(p => !isFolder(p)))]
  }, [notes, query, tag, searching, folderId])

  const create = async () => {
    const page = await createNote(folderId ? { parentId: folderId } : {})
    navigate(`/notes/${page.id}`)
  }

  const newFolder = async () => {
    const page = await createFolder('فولدر جديد', folderId)
    setFolderId(page.id)
    setName(page.title)
    setRenaming(true)
  }

  const open = (p: (typeof notes)[number]) => {
    if (isFolder(p)) {
      setFolderId(p.id)
      setQuery('')
      setTag(undefined)
      return
    }
    navigate(`/notes/${p.id}`)
  }

  const dropFolder = async (id: string) => {
    const folder = notes.find(p => p.id === id)
    if (!folder) return
    const kids = childrenOf(notes, id)
    for (const k of kids) await moveNote(k.id, folder.parentId)
    await removeNote(id)
    // standing inside the deleted folder, or anywhere under it, steps out
    if (folderId && path.some(f => f.id === id)) setFolderId(folder.parentId)
    push('اتمسح الفولدر، والملاحظات اللي جوّه رجعت لمكانه', {
      label: 'تراجع',
      run: () => {
        void restoreNote(folder).then(async () => {
          for (const k of kids) await moveNote(k.id, folder.id)
        })
      }
    })
  }

  const rename = async () => {
    if (!here) return
    await updateNote(here.id, { title: name.trim() || 'فولدر' })
    setRenaming(false)
  }

  return (
    <div className="fw-notes">
      <ScreenHead
        kicker="FREE WAY"
        title="المعرفة"
        trail={
          <div className="fw-inline">
            <IconBtn label="فولدر جديد" onClick={() => void newFolder()}>
              <Icon.folder size={18} />
            </IconBtn>
            <IconBtn label="ملاحظة جديدة" onClick={() => void create()}>
              <Icon.plusSolid size={18} />
            </IconBtn>
          </div>
        }
      />

      {path.length > 0 && (
        <div className="fw-crumbs">
          <button type="button" className="fw-crumbs__c" onClick={() => setFolderId(undefined)}>
            الكل
          </button>
          {path.map((f, i) => (
            <span key={f.id} className="fw-crumbs__i">
              <span className="fw-crumbs__sep">/</span>
              <button
                type="button"
                className={`fw-crumbs__c${i === path.length - 1 ? ' is-here' : ''}`}
                onClick={() => setFolderId(f.id)}
              >
                {noteTitle(f)}
              </button>
            </span>
          ))}
          <button
            type="button"
            className="fw-crumbs__e"
            aria-label="تعديل اسم الفولدر"
            onClick={() => {
              setName(noteTitle(here!))
              setRenaming(true)
            }}
          >
            <Icon.pen size={15} />
          </button>
        </div>
      )}

      <div className="fw-search">
        <Icon.search size={16} />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="ابحث في الملاحظات…"
          aria-label="بحث في الملاحظات"
        />
      </div>

      {tags.length > 0 && (
        <div className="fw-chips">
          <Chip tone={tag ? 'plain' : 'gold'} onClick={() => setTag(undefined)}>
            الكل
          </Chip>
          {tags.map(t => (
            <Chip key={t} tone={tag === t ? 'gold' : 'plain'} onClick={() => setTag(t)}>
              {t}
            </Chip>
          ))}
        </div>
      )}

      {pages === undefined ? (
        <Card>
          <span className="fw-meta">بجيب ملاحظاتك…</span>
        </Card>
      ) : list.length === 0 ? (
        <Empty
          icon={<Icon.notes size={22} />}
          title={query || tag ? 'مفيش نتائج' : 'مفيش ملاحظات لسه'}
          sub={query || tag ? 'جرّب كلمة تانية أو شيل الوسم.' : 'أول ملاحظة تكتبها هتظهر هنا، بأول سطر منها ووسومها.'}
          action={
            <button type="button" className="fw-btn fw-btn--primary" onClick={() => void create()}>
              اكتب ملاحظة
            </button>
          }
        />
      ) : (
        <Card className="fw-card fw-nlist">
          {list.map(p =>
            isFolder(p) ? (
              <SwipeRow key={p.id} label="اسحب أكتر للحذف" onDelete={() => void dropFolder(p.id)}>
                <button type="button" className="fw-note fw-note--folder" onClick={() => open(p)}>
                  <span className="fw-note__top">
                    <Icon.folder size={18} />
                    <span className="fw-note__t">{noteTitle(p)}</span>
                  </span>
                  <span className="fw-note__p">{childrenOf(notes, p.id).length} جوّه</span>
                </button>
              </SwipeRow>
            ) : (
              <button type="button" className="fw-note" key={p.id} onClick={() => open(p)}>
                <span className="fw-note__top">
                  <span className="fw-note__t">{noteTitle(p)}</span>
                  {p.pinned && <span className="fw-note__pin" aria-label="مثبتة" />}
                </span>
                <span className="fw-note__p">{notePreview(p.html ?? '') || 'ملاحظة فاضية'}</span>
                {p.tags.length > 0 && (
                  <span className="fw-note__tags">
                    {[...new Set(p.tags)].slice(0, 3).map(t => (
                      <span className="fw-note__tag" key={t}>
                        {t}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            )
          )}
        </Card>
      )}

      <Sheet open={renaming} onClose={() => setRenaming(false)} title="اسم الفولدر">
        <input
          className="fw-input"
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') void rename()
          }}
          placeholder="اسم الفولدر"
          aria-label="اسم الفولدر"
          autoFocus
        />
        <button type="button" className="fw-btn fw-btn--primary fw-btn--block" onClick={() => void rename()}>
          احفظ الاسم
        </button>
      </Sheet>
    </div>
  )
}

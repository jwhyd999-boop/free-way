import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../design/icons'
import { Card, Chip, Empty, IconBtn, ScreenHead } from '../../design/primitives'
import { useNotes } from '../../data/live'
import { createNote } from '../../data/repo'
import { allTags, filterNotes, notePreview, noteTitle, notesOnly, sortNotes } from './selectors'
import './notes.css'

export default function NotesScreen() {
  const pages = useNotes()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | undefined>(undefined)

  const notes = useMemo(() => notesOnly(pages ?? []), [pages])
  const tags = useMemo(() => allTags(notes).slice(0, 8), [notes])
  const list = useMemo(() => sortNotes(filterNotes(notes, query, tag)), [notes, query, tag])

  const create = async () => {
    const page = await createNote()
    navigate(`/notes/${page.id}`)
  }

  return (
    <div className="fw-notes">
      <ScreenHead
        kicker="FREE WAY"
        title="المعرفة"
        trail={
          <IconBtn label="ملاحظة جديدة" onClick={() => void create()}>
            <Icon.plusSolid size={18} />
          </IconBtn>
        }
      />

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
          sub={
            query || tag
              ? 'جرّب كلمة تانية أو شيل الوسم.'
              : 'أول ملاحظة تكتبها هتظهر هنا، بأول سطر منها ووسومها.'
          }
          action={
            <button type="button" className="fw-btn fw-btn--primary" onClick={() => void create()}>
              اكتب ملاحظة
            </button>
          }
        />
      ) : (
        <Card className="fw-card fw-nlist">
          {list.map(p => (
            <button type="button" className="fw-note" key={p.id} onClick={() => navigate(`/notes/${p.id}`)}>
              <span className="fw-note__top">
                <span className="fw-note__t">{noteTitle(p)}</span>
                {p.pinned && <span className="fw-note__pin" aria-label="مثبتة" />}
              </span>
              <span className="fw-note__p">{notePreview(p.html ?? '') || 'ملاحظة فاضية'}</span>
              {p.tags.length > 0 && (
                <span className="fw-note__tags">
                  {p.tags.slice(0, 3).map(t => (
                    <span className="fw-note__tag" key={t}>
                      {t}
                    </span>
                  ))}
                </span>
              )}
            </button>
          ))}
        </Card>
      )}
    </div>
  )
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { useApp, newBlock } from '../store'
import { useNav } from '../nav'
import { useT, EmptyState, Confirm, Stagger, StaggerItem } from '../ui'
import { db, uid, today, type Attachment, type Block, type Page } from '../core'
import { uploadAttachment, removeAttachment, signedUrl } from '../sync'
import { FwIcon, iconName } from '../icons'

const BLOCK_TYPES: { k: Block['type']; label: string }[] = [
  { k: 'h1', label: 'H1' }, { k: 'h2', label: 'H2' }, { k: 'text', label: '¶' },
  { k: 'bullet', label: '•' }, { k: 'todo', label: '☑' }, { k: 'quote', label: '"' },
  { k: 'code', label: '</>' }, { k: 'divider', label: '—' }
]

const TOKEN = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|~~[^~\n]+~~|\[\[[^\]\n]+\]\]|\[[^\]\n]+\]\([^)\s]+\))/g

/** inline markdown: **bold**, *italic*, `code`, ~~strike~~, [text](url), [[page]] */
function rich(text: string, goPage: (title: string) => void): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let k = 0
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0
    if (at > last) out.push(text.slice(last, at))
    const tok = m[0]
    if (tok.startsWith('**')) out.push(<b key={k++}>{tok.slice(2, -2)}</b>)
    else if (tok.startsWith('~~')) out.push(<s key={k++}>{tok.slice(2, -2)}</s>)
    else if (tok.startsWith('`')) out.push(<code key={k++} className="inline-code">{tok.slice(1, -1)}</code>)
    else if (tok.startsWith('[[')) {
      const title = tok.slice(2, -2)
      out.push(<button key={k++} type="button" className="wl" onClick={e => { e.stopPropagation(); goPage(title) }}>{title}</button>)
    } else if (tok.startsWith('[')) {
      const mm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok)
      if (mm) out.push(<a key={k++} href={mm[2]} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}>{mm[1]}</a>)
      else out.push(tok)
    } else out.push(<i key={k++}>{tok.slice(1, -1)}</i>)
    last = at + tok.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

const SHORTCUT: { re: RegExp; type: Block['type'] }[] = [
  { re: /^#\s$/, type: 'h1' },
  { re: /^##\s$/, type: 'h2' },
  { re: /^[-*•]\s$/, type: 'bullet' },
  { re: /^\[\]\s$/, type: 'todo' },
  { re: /^>\s$/, type: 'quote' },
  { re: /^```\s$/, type: 'code' }
]

function AutoArea(props: {
  bid: string
  value: string
  placeholder?: string
  focus?: boolean
  style?: CSSProperties
  onChange: (v: string) => void
  onFocus?: (el: HTMLTextAreaElement) => void
  onBlur?: () => void
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.max(el.scrollHeight, 26) + 'px'
  }, [props.value])
  useEffect(() => { if (props.focus && ref.current) ref.current.focus() }, [props.focus])
  return (
    <textarea
      ref={ref}
      rows={1}
      value={props.value}
      data-bid={props.bid}
      placeholder={props.placeholder}
      style={props.style}
      onChange={e => props.onChange(e.target.value)}
      onFocus={e => props.onFocus?.(e.currentTarget)}
      onBlur={() => props.onBlur?.()}
      onKeyDown={e => props.onKeyDown?.(e)}
    />
  )
}

export function Notes() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { pages, savePage, removePage, projects } = useApp()
  const { pageId, setPageId } = useNav()
  const [q, setQ] = useState('')
  const [askDelete, setAskDelete] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [files, setFiles] = useState<Attachment[]>([])
  const active = useRef<HTMLTextAreaElement | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const page = pages.find(p => p.id === pageId)

  useEffect(() => {
    let alive = true
    if (!page) { setFiles([]); return }
    db.attachments.where('ownerId').equals(page.id).toArray().then(rows => { if (alive) setFiles(rows) })
    return () => { alive = false }
  }, [page?.id])

  const list = useMemo(() => pages
    .filter(p => !q || (p.title + ' ' + p.blocks.map(b => b.text).join(' ')).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()), [pages, q])

  const backlinks = useMemo(() => {
    if (!page) return []
    return pages.filter(p => p.id !== page.id && p.blocks.some(b => b.text.includes('[[' + page.title + ']]')))
  }, [pages, page])

  const createPage = async (journal = false) => {
    const p: Page = {
      id: uid(), title: journal ? (lang === 'ar' ? 'يوميات ' + today() : 'Journal ' + today()) : (lang === 'ar' ? 'صفحة جديدة' : 'New page'),
      icon: journal ? 'journal' : 'page', blocks: [newBlock('text', '')], tags: [],
      journalDate: journal ? today() : undefined,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    }
    await savePage(p)
    setPageId(p.id)
  }

  const goPage = (title: string) => {
    const hit = pages.find(p => p.title.trim() === title.trim())
    if (hit) setPageId(hit.id)
  }

  if (page) {
    const update = (blocks: Block[]) => savePage({ ...page, blocks })
    const setText = (id: string, text: string) => update(page.blocks.map(x => x.id === id ? { ...x, text } : x))
    const setType = (id: string, type: Block['type']) => update(page.blocks.map(x => x.id === id ? { ...x, type } : x))

    const typeIn = (b: Block, v: string) => {
      if (b.type === 'text' || b.type === 'bullet' || b.type === 'todo') {
        const hit = SHORTCUT.find(s => s.re.test(v))
        // one write: two savePage calls in the same tick would undo each other
        if (hit) { update(page.blocks.map(x => x.id === b.id ? { ...x, type: hit.type, text: v.replace(hit.re, '') } : x)); return }
      }
      setText(b.id, v)
    }

    const insertAfter = (i: number, type: Block['type'] = 'text') => {
      const nb = newBlock(type, '')
      const next = [...page.blocks]
      next.splice(i + 1, 0, nb)
      update(next)
      setEditId(nb.id)
    }

    const wrap = (mark: string) => {
      const el = active.current
      if (!el) return
      const id = el.dataset.bid || ''
      const b = page.blocks.find(x => x.id === id)
      if (!b) return
      const s = el.selectionStart
      const e = el.selectionEnd
      const sel = b.text.slice(s, e) || (lang === 'ar' ? 'نص' : 'text')
      setText(id, b.text.slice(0, s) + mark + sel + mark + b.text.slice(e))
      requestAnimationFrame(() => {
        el.focus()
        el.setSelectionRange(s + mark.length, s + mark.length + sel.length)
      })
    }

    const onKey = (b: Block, e: KeyboardEvent<HTMLTextAreaElement>, i: number) => {
      if (e.key === 'Enter' && !e.shiftKey && b.type !== 'code') {
        e.preventDefault()
        const keep: Block['type'][] = ['bullet', 'todo']
        insertAfter(i, keep.includes(b.type) ? b.type : 'text')
        return
      }
      if (e.key === 'Backspace' && !b.text && page.blocks.length > 1) {
        e.preventDefault()
        const prev = page.blocks[i - 1]
        update(page.blocks.filter(x => x.id !== b.id))
        setEditId(prev ? prev.id : null)
        return
      }
      if (e.metaKey || e.ctrlKey) {
        const k = e.key.toLowerCase()
        if (k === 'b') { e.preventDefault(); wrap('**') }
        else if (k === 'i') { e.preventDefault(); wrap('*') }
        else if (k === 'e') { e.preventDefault(); wrap('`') }
      }
    }

    const addFiles = async (picked: FileList | null) => {
      if (!picked) return
      for (const f of Array.from(picked)) {
        if (f.size > 25 * 1024 * 1024) { window.alert(t('fileTooBig')); continue }
        const a: Attachment = {
          id: uid(), ownerType: 'page', ownerId: page.id, name: f.name,
          mime: f.type || 'application/octet-stream', size: f.size, blob: f, createdAt: new Date().toISOString()
        }
        await db.attachments.put(a)
        void uploadAttachment(a).then(p => { if (p) setFiles(fs => fs.map(x => x.id === a.id ? { ...x, path: p } : x)) })
      }
      setFiles(await db.attachments.where('ownerId').equals(page.id).toArray())
    }
    const dropFile = async (a: Attachment) => {
      await removeAttachment(a)
      setFiles(f => f.filter(x => x.id !== a.id))
    }
    const openFile = async (a: Attachment) => {
      if (a.path) {
        const url = await signedUrl(a.path)
        if (url) { window.open(url, '_blank'); return }
      }
      if (!a.blob) return
      const url = URL.createObjectURL(a.blob)
      window.open(url, '_blank')
      setTimeout(() => URL.revokeObjectURL(url), 20000)
    }

    const placeholder = (b: Block) =>
      b.type === 'h1' ? 'H1' : b.type === 'h2' ? 'H2' : b.type === 'quote' ? (lang === 'ar' ? 'اقتباس' : 'Quote')
        : b.type === 'code' ? 'code' : (lang === 'ar' ? 'اكتب…' : 'Write…')

    const body = (b: Block, i: number) => {
      if (editId === b.id) {
        return (
          <AutoArea
            bid={b.id}
            value={b.text}
            focus
            placeholder={placeholder(b)}
            style={b.type === 'todo' && b.done ? { textDecoration: 'line-through', color: 'var(--muted)' } : undefined}
            onChange={v => typeIn(b, v)}
            onFocus={el => { active.current = el }}
            onBlur={() => setEditId(null)}
            onKeyDown={e => onKey(b, e, i)}
          />
        )
      }
      const shown = b.text ? rich(b.text, goPage) : <span className="muted">{placeholder(b)}</span>
      return <div className="rich" onClick={() => setEditId(b.id)}>{shown}</div>
    }

    return (
      <div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' }}>
          <button className="icon-btn" onClick={() => setPageId(null)} aria-label="back">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <input value={page.icon} onChange={e => savePage({ ...page, icon: e.target.value.slice(0, 2) })}
            style={{ width: 46, textAlign: 'center', fontSize: 20, background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 12, padding: '6px 0' }} />
          <button className="btn sm" onClick={() => setAskDelete(true)} style={{ marginInlineStart: 'auto' }}>{t('delete')}</button>
          <Confirm
            open={askDelete}
            title={t('delete') + '?'}
            body={page.title}
            confirmLabel={t('delete')}
            cancelLabel={t('cancel')}
            onConfirm={() => { removePage(page.id); setAskDelete(false) }}
            onClose={() => setAskDelete(false)}
          />
        </div>

        <input value={page.title} onChange={e => savePage({ ...page, title: e.target.value })}
          placeholder={t('title')}
          style={{ width: '100%', border: 0, background: 'transparent', fontSize: 24, fontWeight: 900, marginBottom: 8 }} />

        <div className="chips" style={{ marginBottom: 12 }}>
          <button className={'chip' + (!page.projectId ? ' on' : '')} onClick={() => savePage({ ...page, projectId: undefined })}>{t('none')}</button>
          {projects.map(p => (
            <button key={p.id} className={'chip' + (page.projectId === p.id ? ' on' : '')} onClick={() => savePage({ ...page, projectId: p.id })}>{p.emoji} {p.name}</button>
          ))}
        </div>

        <div className="md-bar">
          <button type="button" className="md-b" onMouseDown={e => { e.preventDefault(); wrap('**') }}><b>B</b></button>
          <button type="button" className="md-b" onMouseDown={e => { e.preventDefault(); wrap('*') }}><i>I</i></button>
          <button type="button" className="md-b" onMouseDown={e => { e.preventDefault(); wrap('~~') }}><s>S</s></button>
          <button type="button" className="md-b" onMouseDown={e => { e.preventDefault(); wrap('`') }}>{'</>'}</button>
          <span className="md-sep" />
          {(['h1', 'h2', 'bullet', 'todo', 'quote'] as Block['type'][]).map(k => (
            <button key={k} type="button" className={'md-b' + (editId && page.blocks.find(b => b.id === editId)?.type === k ? ' on' : '')}
              onMouseDown={e => { e.preventDefault(); if (editId) setType(editId, k) }}>
              {k === 'h1' ? 'H1' : k === 'h2' ? 'H2' : k === 'bullet' ? '•' : k === 'todo' ? '☑' : '"'}
            </button>
          ))}
        </div>

        <div className="card" style={{ paddingTop: 10 }}>
          {page.blocks.map((b, i) => (
            <div key={b.id} className={'block ' + b.type}>
              {b.type === 'divider' ? <hr /> : b.type === 'todo' ? (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
                  <button onClick={() => update(page.blocks.map(x => x.id === b.id ? { ...x, done: !x.done } : x))}
                    className={'check' + (b.done ? ' on' : '')} style={{ width: 20, height: 20, marginTop: 4 }}>
                    {b.done && <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5" /></svg>}
                  </button>
                  <div style={{ flex: 1 }}>{body(b, i)}</div>
                </div>
              ) : b.type === 'bullet' ? (
                <div style={{ display: 'flex', gap: 9 }}>
                  <span style={{ color: 'var(--accent)', fontWeight: 900 }}>•</span>
                  <div style={{ flex: 1 }}>{body(b, i)}</div>
                </div>
              ) : body(b, i)}
              <button className="del" onClick={() => update(page.blocks.filter(x => x.id !== b.id))} aria-label="delete"><FwIcon name="x" size={13} /></button>
              {i === page.blocks.length - 1 && (
                <div className="chips" style={{ marginTop: 6 }}>
                  {BLOCK_TYPES.map(bt => (
                    <button key={bt.k} className="chip" style={{ padding: '4px 9px', fontSize: 11.5 }}
                      onClick={() => update([...page.blocks, newBlock(bt.k, '')])}>{bt.label}</button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="card" style={{ marginTop: 12 }}>
          <div className="h-row"><h3>{t('attachments')}</h3><span className="pill">{files.length}</span></div>
          {files.map(a => (
            <div key={a.id} className="file-row">
              <button className="linkish" onClick={() => openFile(a)}>{a.name}</button>
              <span className="muted" style={{ fontSize: 11.5 }}>
                {a.path ? <span title={t('synced')}>☁ </span> : null}
                <span dir="ltr">{Math.max(1, Math.round(a.size / 1024))} KB</span>
              </span>
              <button className="del" onClick={() => dropFile(a)} aria-label="delete"><FwIcon name="x" size={13} /></button>
            </div>
          ))}
          <input ref={fileRef} type="file" multiple style={{ display: 'none' }} onChange={e => { void addFiles(e.target.files); e.target.value = '' }} />
          <button className="btn sm" style={{ marginTop: 8 }} onClick={() => fileRef.current?.click()}>+ {t('addFile')}</button>
        </div>

        {backlinks.length > 0 && (
          <div className="card">
            <div className="h-row"><h3>{t('backlinks')}</h3><span className="pill">{backlinks.length}</span></div>
            {backlinks.map(b => (
              <button key={b.id} className="page-item" style={{ width: '100%' }} onClick={() => setPageId(b.id)}>
                <span className="ic">{b.icon}</span><span style={{ flex: 1, textAlign: 'start' }}>{b.title}</span>
              </button>
            ))}
          </div>
        )}

        <p className="muted" style={{ fontSize: 12 }}>
          {lang === 'ar'
            ? 'اكتب [[اسم صفحة]] وهتلاقي رابط راجع هنا. **عريض** *مايل* `كود` ~~مشطوب~~. ابدأ سطر بـ # أو - أو [] أو > وتحوّل لنوع تاني، و Enter سطر جديد.'
            : 'Type [[page name]] to backlink. **bold** *italic* `code` ~~strike~~. Start a line with #, -, [] or > to switch type; Enter starts a new line.'}
        </p>
      </div>
    )
  }

  return (
    <div>
      <div className="hello" style={{ marginBottom: 12 }}>
        <h1>{t('notes')}</h1>
        <p>{pages.length} {t('notes')}</p>
      </div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('search')}
          style={{ flex: 1, background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 14, padding: '11px 14px', fontSize: 14 }} />
        <button className="btn primary" onClick={() => createPage(false)}>+</button>
      </div>
      <button className="btn block" style={{ marginBottom: 12 }} onClick={() => createPage(true)}><FwIcon name="journal" size={16} /> {t('journal')} · {today()}</button>

      <Stagger>
      {list.map(p => (
        <StaggerItem key={p.id} className="page-item" onClick={() => setPageId(p.id)}>
          <span className="ic"><FwIcon name={iconName(p.icon || 'page')} size={16} /></span>
          <span style={{ flex: 1, textAlign: 'start' }}>
            <b style={{ fontSize: 14 }}>{p.title || t('newPage')}</b>
            <div className="muted" style={{ fontSize: 11.5 }}>{p.blocks.filter(b => b.text).slice(0, 1).map(b => b.text).join('').slice(0, 60) || '—'}</div>
          </span>
          {p.projectId && <span className="pill">{projects.find(x => x.id === p.projectId)?.name}</span>}
        </StaggerItem>
      ))}
      </Stagger>
      {list.length === 0 && (
        <EmptyState
          icon="notes"
          title={lang === 'ar' ? 'لسه مفيش ملاحظات' : 'No notes yet'}
          hint={lang === 'ar' ? 'اكتب أفكارك، يومياتك، أو أي حاجة عايز ترجعلها بعدين.' : 'Write ideas, a journal, anything you want to come back to.'}
          action={lang === 'ar' ? 'اكتب أول ملاحظة' : 'Write your first note'}
          onAction={() => createPage()} />
      )}
    </div>
  )
}

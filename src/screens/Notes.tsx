import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp, newBlock } from '../store'
import { useNav } from '../nav'
import { useT, EmptyState, Confirm, Stagger, StaggerItem } from '../ui'
import { db, uid, today, type Attachment, type Page } from '../core'
import { uploadAttachment, removeAttachment, signedUrl } from '../sync'
import { FwIcon, iconName } from '../icons'
import { NoteEditor, blocksToHtml } from './NoteEditor'

export function Notes() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { pages, savePage, removePage, projects } = useApp()
  const { pageId, setPageId } = useNav()
  const [q, setQ] = useState('')
  const [askDelete, setAskDelete] = useState(false)
  const [files, setFiles] = useState<Attachment[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  const page = pages.find(p => p.id === pageId)

  useEffect(() => {
    let alive = true
    if (!page) { setFiles([]); return }
    db.attachments.where('ownerId').equals(page.id).toArray().then(rows => { if (alive) setFiles(rows) })
    return () => { alive = false }
  }, [page?.id])

  const list = useMemo(() => pages
    .filter(p => !q || (p.title + ' ' + (p.html ?? '') + ' ' + p.blocks.map(b => b.text).join(' ')).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()), [pages, q])

  const backlinks = useMemo(() => {
    if (!page) return []
    return pages.filter(p => p.id !== page.id && (p.html ?? '').includes('[[' + page.title + ']]'))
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

  if (page) {
    // an old note keeps its blocks until it is opened once; then it lives as one document
    const html = page.html ?? blocksToHtml(page.blocks)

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

        <NoteEditor
          html={html}
          placeholder={lang === 'ar' ? 'اكتب…' : 'Write…'}
          onChange={h => savePage({ ...page, html: h })}
        />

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
            ? 'Ctrl+B عريض، Ctrl+I مايل، Ctrl+E كود. Enter سطر جديد، و- أو 1. أو [] في أول السطر بيعمل قائمة.'
            : 'Ctrl+B bold, Ctrl+I italic, Ctrl+E code. Enter for a new line; - or 1. or [] at the start makes a list.'}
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
            <div className="muted" style={{ fontSize: 11.5 }}>
              {((p.html ?? '').replace(/<[^>]+>/g, ' ').trim() || p.blocks.map(b => b.text).join(' ')).slice(0, 60) || '—'}
            </div>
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

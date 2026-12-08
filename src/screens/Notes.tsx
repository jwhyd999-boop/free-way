import { useMemo, useState } from 'react'
import { useApp, newBlock } from '../store'
import { useNav } from '../nav'
import { useT, EmptyState, Confirm, Stagger, StaggerItem } from '../ui'
import { uid, today, type Block, type Page } from '../core'
import { FwIcon, iconName } from '../icons'

const BLOCK_TYPES: { k: Block['type']; label: string }[] = [
  { k: 'h1', label: 'H1' }, { k: 'h2', label: 'H2' }, { k: 'text', label: '¶' },
  { k: 'bullet', label: '•' }, { k: 'todo', label: 'todo' }, { k: 'quote', label: 'quote' },
  { k: 'code', label: '</>' }, { k: 'divider', label: '—' }
]

export function Notes() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { pages, savePage, removePage, projects } = useApp()
  const { pageId, setPageId } = useNav()
  const [q, setQ] = useState('')
  const [askDelete, setAskDelete] = useState(false)
  const page = pages.find(p => p.id === pageId)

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

  if (page) {
    const update = (blocks: Block[]) => savePage({ ...page, blocks })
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

        <div className="card" style={{ paddingTop: 10 }}>
          {page.blocks.map((b, i) => (
            <div key={b.id} className={'block ' + b.type}>
              {b.type === 'divider' ? <hr /> : b.type === 'todo' ? (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
                  <button onClick={() => update(page.blocks.map(x => x.id === b.id ? { ...x, done: !x.done } : x))}
                    className={'check' + (b.done ? ' on' : '')} style={{ width: 20, height: 20, marginTop: 4 }}>
                    {b.done && <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5" /></svg>}
                  </button>
                  <textarea rows={1} value={b.text} placeholder="…"
                    style={{ textDecoration: b.done ? 'line-through' : 'none', color: b.done ? 'var(--muted)' : 'inherit' }}
                    onChange={e => update(page.blocks.map(x => x.id === b.id ? { ...x, text: e.target.value } : x))} />
                </div>
              ) : b.type === 'bullet' ? (
                <div style={{ display: 'flex', gap: 9 }}>
                  <span style={{ color: 'var(--accent)', fontWeight: 900 }}>•</span>
                  <textarea rows={1} value={b.text} placeholder="…" onChange={e => update(page.blocks.map(x => x.id === b.id ? { ...x, text: e.target.value } : x))} />
                </div>
              ) : (
                <textarea rows={1} value={b.text} placeholder={b.type === 'h1' ? 'H1' : '…'}
                  onChange={e => update(page.blocks.map(x => x.id === b.id ? { ...x, text: e.target.value } : x))} />
              )}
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
          {lang === 'ar' ? 'اكتب [[اسم صفحة]] في أي سطر وهتلاقي رابط راجع هنا.' : 'Type [[page name]] in any block to create a backlink.'}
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

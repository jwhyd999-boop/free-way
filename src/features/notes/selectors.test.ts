import { describe, expect, it } from 'vitest'
import type { Page } from '../../core'
import {
  allTags,
  childrenOf,
  descendantIds,
  filterNotes,
  folderPath,
  folders,
  isFolder,
  notePreview,
  noteTitle,
  parseTags,
  sortNotes
} from './selectors'

const page = (p: Partial<Page>): Page => ({
  id: p.id ?? 'n1',
  title: p.title ?? '',
  icon: '',
  blocks: [],
  html: p.html ?? '',
  tags: p.tags ?? [],
  createdAt: p.createdAt ?? '2026-12-01T10:00:00.000Z',
  updatedAt: p.updatedAt ?? '2026-12-01T10:00:00.000Z',
  ...p
})

describe('notePreview', () => {
  it('turns html into one readable line', () => {
    expect(notePreview('<h1>عنوان</h1><p>سطر <b>مهم</b></p>')).toBe('عنوان سطر مهم')
  })

  it('decodes entities and collapses whitespace', () => {
    expect(notePreview('<p>a&nbsp;&amp;&nbsp;b</p>')).toBe('a & b')
  })

  it('cuts long text with an ellipsis', () => {
    const out = notePreview(`<p>${'ا'.repeat(200)}</p>`, 20)
    expect(out.length).toBe(21)
    expect(out.endsWith('…')).toBe(true)
  })

  it('is empty for an empty note', () => {
    expect(notePreview('<p></p>')).toBe('')
  })
})

describe('filterNotes', () => {
  const pages = [
    page({ id: 'a', title: 'أفكار الفلوس', html: '<p>تقسيم الميزانية</p>', tags: ['شغل'] }),
    page({ id: 'b', title: 'قراءة', html: '<p>كتاب عن العادات</p>', tags: ['شخصي'] }),
    page({ id: 'c', title: '', html: '<p>مذكرة سريعة عن الفلوس</p>' })
  ]

  it('searches the title, the body and the tags', () => {
    expect(filterNotes(pages, 'الفلوس').map(p => p.id)).toEqual(['a', 'c'])
    expect(filterNotes(pages, 'العادات').map(p => p.id)).toEqual(['b'])
    expect(filterNotes(pages, 'شخصي').map(p => p.id)).toEqual(['b'])
  })

  it('filters by tag and returns everything with no query', () => {
    expect(filterNotes(pages, '', 'شغل').map(p => p.id)).toEqual(['a'])
    expect(filterNotes(pages, '')).toHaveLength(3)
  })
})

describe('sortNotes', () => {
  it('puts pinned notes first, then the most recently updated', () => {
    const out = sortNotes([
      page({ id: 'old', updatedAt: '2026-12-01T00:00:00.000Z' }),
      page({ id: 'new', updatedAt: '2026-12-10T00:00:00.000Z' }),
      page({ id: 'pin', pinned: true, updatedAt: '2026-11-01T00:00:00.000Z' })
    ])
    expect(out.map(p => p.id)).toEqual(['pin', 'new', 'old'])
  })
})

describe('tags and titles', () => {
  it('counts tags and lists the most used first', () => {
    const tags = allTags([
      page({ id: 'a', tags: ['شغل', 'أفكار'] }),
      page({ id: 'b', tags: ['شغل'] })
    ])
    expect(tags[0]).toBe('شغل')
  })

  it('parses a comma separated tag field, deduped', () => {
    expect(parseTags('شغل، أفكار, شغل ,')).toEqual(['شغل', 'أفكار'])
  })

  it('falls back to a readable title for an untitled note', () => {
    expect(noteTitle(page({ title: '  ' }))).toBe('بدون عنوان')
    expect(noteTitle(page({ title: 'أفكار' }))).toBe('أفكار')
  })
})

describe('folders', () => {
  const all = [
    page({ id: 'f1', title: 'شغل', icon: 'folder' }),
    page({ id: 'f2', title: 'عملاء', icon: 'folder', parentId: 'f1' }),
    page({ id: 'n1', title: 'ملاحظة جوّه', parentId: 'f2' }),
    page({ id: 'n2', title: 'ملاحظة بره' })
  ]

  it('knows a folder from a note', () => {
    expect(all.filter(isFolder).map(p => p.id)).toEqual(['f1', 'f2'])
    expect(folders(all).map(p => p.id)).toEqual(['f1', 'f2'])
  })

  it('lists what is directly inside a folder, and the top level when there is none', () => {
    expect(childrenOf(all, 'f1').map(p => p.id)).toEqual(['f2'])
    expect(childrenOf(all, 'f2').map(p => p.id)).toEqual(['n1'])
    expect(childrenOf(all).map(p => p.id)).toEqual(['f1', 'n2'])
  })

  it('walks the path from the top down', () => {
    expect(folderPath(all, 'f2').map(p => p.id)).toEqual(['f1', 'f2'])
    expect(folderPath(all, 'n1').map(p => p.id)).toEqual(['f1', 'f2', 'n1'])
    expect(folderPath(all)).toEqual([])
  })

  it('collects everything under a folder at any depth, and stops on a loop', () => {
    expect(descendantIds(all, 'f1').sort()).toEqual(['f2', 'n1'])
    const loop = [page({ id: 'a', title: 'أ', parentId: 'b' }), page({ id: 'b', title: 'ب', parentId: 'a' })]
    expect(descendantIds(loop, 'a')).toEqual(['b'])
    expect(folderPath(loop, 'a').length).toBeLessThan(25)
  })
})

import { isBlank, noteText } from './selectors'

describe('note text hygiene', () => {
  it('drops script and style bodies, and decodes entities exactly once', () => {
    expect(noteText('<style>.x{color:red}</style><p>أهلا</p><script>alert(1)</script>')).toBe('أهلا')
    expect(notePreview('<p>&amp;lt;وسم&amp;gt;</p>')).toBe('&lt;وسم&gt;')
    expect(notePreview('<p>It&#39;s &#x627;</p>')).toBe("It's ا")
  })

  it('searches the whole body, hamza-free, word by word', () => {
    const long = page({ id: 'long', html: `<p>${'كلام '.repeat(120)}الكنز في الآخر</p>` })
    expect(filterNotes([long], 'الكنز').map(p => p.id)).toEqual(['long'])
    expect(filterNotes([page({ id: 'a', title: 'أفكار الشغل' })], 'افكار شغل')).toHaveLength(1)
  })

  it('a picture-only note is not blank', () => {
    expect(isBlank(page({ html: '<p><img src="x.png"></p>' }))).toBe(false)
    expect(isBlank(page({ html: '<p></p>' }))).toBe(true)
  })

  it('parses tags without hashes or hamza duplicates', () => {
    expect(parseTags('#شغل، أفكار, افكار')).toEqual(['شغل', 'أفكار'])
  })

  it('an orphaned note surfaces at the top level instead of vanishing', () => {
    const orphan = page({ id: 'o', title: 'يتيمة', parentId: 'gone-folder' })
    expect(childrenOf([orphan]).map(p => p.id)).toEqual(['o'])
    expect(childrenOf([orphan], 'gone-folder')).toEqual([])
  })

  it('a folder loop gives each folder once', () => {
    const loop = [
      page({ id: 'a', icon: 'folder', parentId: 'b' }),
      page({ id: 'b', icon: 'folder', parentId: 'a' })
    ]
    expect(folderPath(loop, 'a').map(p => p.id)).toEqual(['b', 'a'])
  })
})

import { describe, expect, it } from 'vitest'
import type { Page } from '../../core'
import { allTags, filterNotes, notePreview, noteTitle, parseTags, sortNotes } from './selectors'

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

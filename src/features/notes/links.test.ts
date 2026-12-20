import { describe, expect, it } from 'vitest'
import type { Page } from '../../core'
import { backlinks, linksIn, outgoing, resolveLink } from './links'

const page = (id: string, title: string, html = ''): Page => ({
  id,
  title,
  icon: '',
  blocks: [],
  html,
  tags: [],
  createdAt: '',
  updatedAt: ''
})

const pages = [
  page('a', 'خطة الشهر', '<p>شوف [[الاجتماعات]] و[[ميزانية البيت]]</p>'),
  page('b', 'الاجتماعات'),
  page('c', 'ميزانية البيت', '<p>مرتبط بـ [[خطة الشهر]]</p>')
]

describe('linksIn', () => {
  it('reads the titles in the body, once each', () => {
    expect(linksIn('<p>[[واحد]] و[[اتنين]] و[[واحد]]</p>')).toEqual(['واحد', 'اتنين'])
  })
  it('works across the tags Tiptap writes', () => {
    expect(linksIn('<h2>عنوان</h2><p><strong>[[مهم]]</strong> نص</p>')).toEqual(['مهم'])
  })
  it('ignores an empty pair and an unclosed one', () => {
    expect(linksIn('<p>[[]] و [[مفتوح</p>')).toEqual([])
  })
  it('gives nothing for a note with no body', () => {
    expect(linksIn(undefined)).toEqual([])
  })
})

describe('resolveLink', () => {
  it('finds a note by its title, whatever the case or spacing', () => {
    expect(resolveLink('  الاجتماعات ', pages)?.id).toBe('b')
    expect(resolveLink('Meeting', [page('x', 'MEETING')])?.id).toBe('x')
  })
  it('says nothing when no note carries that title', () => {
    expect(resolveLink('مش موجود', pages)).toBeUndefined()
  })
})

describe('outgoing and backlinks', () => {
  it('marks which links land and which do not', () => {
    expect(outgoing(pages[0], pages)).toEqual([
      { id: 'b', title: 'الاجتماعات', resolved: true },
      { id: 'c', title: 'ميزانية البيت', resolved: true }
    ])
    expect(outgoing(page('z', 'x', '[[ولا حاجة]]'), pages)[0].resolved).toBe(false)
  })
  it('lists the notes that point here, and never itself', () => {
    expect(backlinks(pages[1], pages).map(p => p.id)).toEqual(['a'])
    expect(backlinks(page('s', 'نفسي', '<p>[[نفسي]]</p>'), [page('s', 'نفسي', '<p>[[نفسي]]</p>')])).toEqual([])
  })
})

describe('link targets', () => {
  it('a folder is not a link target, and the freshest duplicate wins', () => {
    const folder = { ...page('f', 'شغل'), icon: 'folder' }
    const old = { ...page('old', 'شغل'), updatedAt: '2026-01-01T00:00:00.000Z' }
    const fresh = { ...page('fresh', 'شغل'), updatedAt: '2026-12-01T00:00:00.000Z' }
    expect(resolveLink('شغل', [folder, old, fresh])?.id).toBe('fresh')
    expect(resolveLink('شغل', [folder])).toBeUndefined()
  })
})

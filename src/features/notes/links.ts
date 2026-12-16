/* ============================================================
   FREE WAY — note links
   A link is written as [[عنوان الملاحظة]] anywhere in the body.
   Nothing extra is stored: the links are read out of the HTML
   each time, so renaming a note breaks its links visibly instead
   of leaving a hidden row pointing at nothing.
   ============================================================ */
import type { Page } from '../../core'
import { noteTitle } from './selectors'

export const LINK_RE = /\[\[([^[\]\n]{1,80})\]\]/g

const plain = (html: string): string =>
  html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")

/** The titles a note points at, in order, without repeats. */
export function linksIn(html: string | undefined): string[] {
  const text = plain(html ?? '')
  const out: string[] = []
  for (const m of text.matchAll(LINK_RE)) {
    const t = m[1].trim()
    if (t && !out.some(x => x.toLowerCase() === t.toLowerCase())) out.push(t)
  }
  return out
}

const key = (s: string) => s.trim().toLowerCase()

/** The note a [[link]] lands on, if there is one. Journal pages are not link targets. */
export function resolveLink(title: string, pages: Page[]): Page | undefined {
  const k = key(title)
  return pages.find(p => !p.journalDate && key(noteTitle(p)) === k)
}

export interface LinkRef {
  id: string
  title: string
  resolved: boolean
}

/** What this note points at, and whether each one lands somewhere. */
export function outgoing(page: Page, pages: Page[]): LinkRef[] {
  return linksIn(page.html).map(title => {
    const hit = resolveLink(title, pages)
    return { id: hit?.id ?? '', title, resolved: Boolean(hit) }
  })
}

/** Notes that point at this one. */
export function backlinks(page: Page, pages: Page[]): Page[] {
  const k = key(noteTitle(page))
  return pages.filter(p => p.id !== page.id && !p.journalDate && linksIn(p.html).some(t => key(t) === k))
}

/* ============================================================
   FREE WAY — knowledge selectors
   A note is a Page. The editor stores HTML; the list needs a
   readable preview, so the tags and the text are derived here
   rather than in the component.
   ============================================================ */
import type { Page } from '../../core'

/** Tags are stripped, entities decoded and runs of space collapsed. */
export function notePreview(html: string, limit = 120): string {
  const text = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > limit ? `${text.slice(0, limit).trimEnd()}…` : text
}

export const isBlank = (page: Page): boolean => !page.title.trim() && notePreview(page.html ?? '', 1) === ''

/** The pages table also holds the daily journal; those live in Today, not here. */
export const notesOnly = (pages: Page[]): Page[] => pages.filter(p => !p.journalDate)

export function filterNotes(pages: Page[], query: string, tag?: string): Page[] {
  const q = query.trim().toLowerCase()
  return pages.filter(p => {
    if (tag && !p.tags.includes(tag)) return false
    if (!q) return true
    const hay = `${p.title} ${notePreview(p.html ?? '', 400)} ${p.tags.join(' ')}`.toLowerCase()
    return hay.includes(q)
  })
}

/** Pinned first, then most recently touched. */
export function sortNotes(pages: Page[]): Page[] {
  return [...pages].sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1
    return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
  })
}

export function allTags(pages: Page[]): string[] {
  const seen = new Map<string, number>()
  for (const p of pages) for (const t of p.tags) seen.set(t, (seen.get(t) ?? 0) + 1)
  return [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t)
}

export const noteTitle = (page: Page): string => page.title.trim() || 'بدون عنوان'

export function parseTags(raw: string): string[] {
  return raw
    .split(/[،,]/)
    .map(s => s.trim())
    .filter(Boolean)
    .filter((t, i, arr) => arr.indexOf(t) === i)
    .slice(0, 8)
}

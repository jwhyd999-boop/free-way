/* ============================================================
   FREE WAY — knowledge selectors
   A note is a Page. The editor stores HTML; the list needs a
   readable preview, so the tags and the text are derived here
   rather than in the component.
   ============================================================ */
import type { Page } from '../../core'
import { normalize, queryTokens } from '../search/selectors'

const ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'"
}

/** The readable text of a note body: tags and scripts out, entities decoded once. */
export function noteText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body: string) => {
      if (body.startsWith('#x')) {
        const code = parseInt(body.slice(2), 16)
        return Number.isFinite(code) ? String.fromCodePoint(code) : whole
      }
      if (body.startsWith('#')) {
        const code = Number(body.slice(1))
        return Number.isFinite(code) ? String.fromCodePoint(code) : whole
      }
      return ENTITIES[body] ?? whole
    })
    .replace(/\s+/g, ' ')
    .trim()
}

/** One readable line for the list, cut at `limit` characters with an ellipsis. */
export function notePreview(html: string, limit = 120): string {
  if (limit <= 0) return ''
  const text = noteText(html)
  if (text.length <= limit) return text
  // never leave half of an emoji or a combining mark at the cut
  const cut = text.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '').trimEnd()
  return `${cut}…`
}

/** A note holding only a picture or a divider is not blank, however empty its text. */
export const isBlank = (page: Page): boolean =>
  !page.title.trim() && notePreview(page.html ?? '', 1) === '' && !/<(img|hr|table)[\s>]/i.test(page.html ?? '')

/** The pages table also holds the daily journal; those live in Today, not here. */
export const notesOnly = (pages: Page[]): Page[] => pages.filter(p => !p.journalDate)

export function filterNotes(pages: Page[], query: string, tag?: string): Page[] {
  const tokens = queryTokens(query)
  const wantedTag = tag ? normalize(tag) : ''
  return pages.filter(p => {
    if (wantedTag && !p.tags.some(t => normalize(t) === wantedTag)) return false
    if (!tokens.length) return true
    // the whole body, not just its first lines, and hamza-free like the palette
    const hay = normalize(`${p.title} ${noteText(p.html ?? '')} ${p.tags.join(' ')}`)
    return tokens.every(token => hay.includes(token))
  })
}

/** Pinned first, then most recently touched. */
export function sortNotes(pages: Page[]): Page[] {
  return [...pages].sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1
    return (
      (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') ||
      noteTitle(a).localeCompare(noteTitle(b), 'ar')
    )
  })
}

export function allTags(pages: Page[]): string[] {
  const seen = new Map<string, number>()
  for (const p of pages) for (const t of new Set(p.tags)) seen.set(t, (seen.get(t) ?? 0) + 1)
  return [...seen.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar'))
    .map(([t]) => t)
}

export const noteTitle = (page: Page): string => page.title.trim() || 'بدون عنوان'

export function parseTags(raw: string): string[] {
  const seen = new Set<string>()
  return raw
    .split(/[،,]/)
    .map(s => s.trim().replace(/^#+/, '').trim())
    .filter(Boolean)
    .filter(t => {
      const key = normalize(t)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 8)
}

/* ---------- folders ---------- */
/* A folder is a note whose icon is 'folder'. Both the icon and parentId already
   travel in the note body, so folders sync without a new column. */
export const isFolder = (p: Page): boolean => p.icon === 'folder'

export const folders = (pages: Page[]): Page[] => notesOnly(pages).filter(isFolder)

/**
 * The notes directly inside a folder; no parent means the top level. A note
 * whose folder was deleted on another device (or whose parent is not a
 * folder at all) surfaces at the top instead of vanishing from every list.
 */
export function childrenOf(pages: Page[], parentId?: string): Page[] {
  const all = notesOnly(pages)
  if (parentId) {
    if (!all.some(p => p.id === parentId && isFolder(p))) return []
    return all.filter(p => p.parentId === parentId)
  }
  const folderIds = new Set(all.filter(isFolder).map(p => p.id))
  return all.filter(p => !p.parentId || !folderIds.has(p.parentId))
}

/** The chain of folders from the top down to `id`. */
export function folderPath(pages: Page[], id?: string): Page[] {
  const all = notesOnly(pages)
  const out: Page[] = []
  const seen = new Set<string>()
  let cur = id ? all.find(p => p.id === id) : undefined
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    out.unshift(cur)
    const parent = cur.parentId
    // the chain only climbs through folders; a note parent ends it
    cur = parent ? all.find(p => p.id === parent && isFolder(p)) : undefined
  }
  return out
}

/** Everything inside a folder, at any depth. */
export function descendantIds(pages: Page[], id: string): string[] {
  const out: string[] = []
  const seen = new Set<string>([id])
  const walk = (parent: string) => {
    for (const p of notesOnly(pages)) {
      if (p.parentId === parent && !seen.has(p.id)) {
        seen.add(p.id)
        out.push(p.id)
        walk(p.id)
      }
    }
  }
  walk(id)
  return out
}

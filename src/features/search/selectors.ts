/* ============================================================
   FREE WAY — search
   One index built from whatever is already loaded, and a small
   scorer over it. Arabic is normalised first: people type أ as ا
   and forget the hamza, so the index and the query both lose the
   diacritics before they are compared.
   ============================================================ */
import Fuse from 'fuse.js'
import { ymd, type CalEvent, type Habit, type Page, type Project, type Task } from '../../core'
import type { MoneyAccount, Txn } from '../../money'

export type DocKind = 'task' | 'note' | 'event' | 'txn' | 'habit' | 'project' | 'account' | 'command'

export interface Doc {
  id: string
  kind: DocKind
  title: string
  sub: string
  /** where it goes, or nothing for a command that acts in place */
  to?: string
  /** the command id, when this is something the palette can do */
  action?: string
}

const DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g

/** Lowercase, no tashkeel, and the letter variants people actually type. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    // Persian-keyboard variants and Arabic-Indic digits people paste in
    .replace(/ی/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim()
}

/** The words of a query, normalised: every one of them has to match somewhere. */
export const queryTokens = (query: string): string[] => normalize(query).split(' ').filter(Boolean)

const scoreOne = (t: string, s: string, q: string): number => {
  if (t === q) return 120
  if (t.startsWith(q)) return 100
  // people drop the definite article when they search: الفلوس as فلوس
  if (t.split(' ').some(w => w.startsWith(q) || w.replace(/^ال/, '').startsWith(q))) return 80
  if (t.includes(q)) return 60
  if (s.includes(q)) return 30
  return 0
}

/**
 * 0 means no match. Bigger is a better match. A multi-word query matches when
 * every word lands somewhere in the title or the sub, in any order — «فلوس
 * الشهر» finds «ميزانية فلوس آخر الشهر» — and the whole phrase, when it
 * appears as typed, still outranks the scattered words.
 */
export function score(title: string, sub: string, query: string): number {
  const q = normalize(query)
  if (!q) return 1
  const t = normalize(title)
  const s = normalize(sub)
  const phrase = scoreOne(t, s, q)
  const tokens = q.split(' ').filter(Boolean)
  if (tokens.length < 2) return phrase
  let total = 0
  for (const token of tokens) {
    const one = scoreOne(t, s, token)
    if (one === 0) return 0
    total += one
  }
  return Math.max(phrase, Math.round(total / tokens.length) + 10)
}

export const KIND_LABEL: Record<DocKind, string> = {
  task: 'مهمة',
  note: 'ملاحظة',
  event: 'موعد',
  txn: 'حركة',
  habit: 'عادة',
  project: 'بورد',
  account: 'حساب',
  command: 'أمر'
}

const ACCOUNT_KIND: Record<string, string> = { cash: 'كاش', bank: 'بنك', wallet: 'محفظة' }

const money = (n: number) => `${n.toLocaleString('en-US')} ج.م`

const dayLabel = (iso: string, now = new Date()): string => {
  const today = ymd(now)
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const key = ymd(d)
  if (key === today) return 'النهاردة'
  if (key === ymd(tomorrow)) return 'بكرة'
  return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })
}

export function buildDocs(input: {
  tasks?: Task[]
  notes?: Page[]
  events?: CalEvent[]
  txns?: Txn[]
  habits?: Habit[]
  projects?: Project[]
  accounts?: MoneyAccount[]
  now?: Date
}): Doc[] {
  const now = input.now ?? new Date()
  const docs: Doc[] = []
  for (const t of input.tasks ?? []) {
    if (t.status === 'archived') continue
    docs.push({
      id: `task:${t.id}`,
      kind: 'task',
      title: t.title,
      sub: [
        t.status === 'done' ? 'مهمة خلصت' : 'مهمة',
        t.dueAt ? dayLabel(t.dueAt, now) : '',
        ...t.tags.map(tag => `#${tag}`),
        (t.description ?? '').trim().slice(0, 60)
      ]
        .filter(Boolean)
        .join(' · '),
      to: '/tasks'
    })
  }
  for (const p of input.notes ?? []) {
    if (p.journalDate || p.icon === 'folder') continue
    const text = (p.html ?? '')
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&(?:nbsp|amp|lt|gt|quot|#39|apos);/g, e =>
        e === '&nbsp;' ? ' ' : e === '&amp;' ? '&' : e === '&lt;' ? '<' : e === '&gt;' ? '>' : e === '&quot;' ? '"' : "'"
      )
      .replace(/\s+/g, ' ')
      .trim()
    docs.push({
      id: `note:${p.id}`,
      kind: 'note',
      title: p.title.trim() || text.slice(0, 40) || 'ملاحظة بدون عنوان',
      sub: [text.slice(0, 90), ...p.tags.map(tag => `#${tag}`)].filter(Boolean).join(' · ') || 'ملاحظة',
      to: `/notes/${p.id}`
    })
  }
  for (const e of input.events ?? []) {
    docs.push({
      id: `event:${e.id}`,
      kind: 'event',
      title: e.title,
      sub: `موعد · ${dayLabel(e.startAt, now)}${e.recurrence && e.recurrence.freq !== 'custom' ? ' · متكرر' : ''}`,
      to: '/today'
    })
  }
  for (const x of input.txns ?? []) {
    docs.push({
      id: `txn:${x.id}`,
      kind: 'txn',
      title: `${x.note?.trim() || x.category || 'حركة'} · ${money(x.amount)}`,
      sub: `حركة · ${dayLabel(x.at, now)}${x.category ? ` · ${x.category}` : ''}`,
      to: '/money'
    })
  }
  for (const h of input.habits ?? []) {
    if (h.archived) continue
    docs.push({
      id: `habit:${h.id}`,
      kind: 'habit',
      title: h.name,
      sub: `عادة · ${h.targetPerWeek} مرات في الأسبوع`,
      to: '/habits'
    })
  }
  for (const p of input.projects ?? []) {
    if (p.archived) continue
    docs.push({
      id: `project:${p.id}`,
      kind: 'project',
      title: p.name,
      sub: `بورد · ${(p.columns ?? []).length} عمود`,
      to: '/boards'
    })
  }
  for (const a of input.accounts ?? []) {
    docs.push({
      id: `account:${a.id}`,
      kind: 'account',
      title: a.name,
      sub: `حساب · ${ACCOUNT_KIND[a.kind] ?? a.kind}`,
      to: '/money'
    })
  }
  return docs
}

export const COMMANDS: Doc[] = [
  { id: 'cmd:task', kind: 'command', title: 'مهمة جديدة', sub: 'أمر', action: 'new-task' },
  { id: 'cmd:note', kind: 'command', title: 'ملاحظة جديدة', sub: 'أمر', action: 'new-note' },
  { id: 'cmd:txn', kind: 'command', title: 'حركة فلوس جديدة', sub: 'أمر', action: 'new-txn' },
  { id: 'cmd:habit', kind: 'command', title: 'عادة جديدة', sub: 'أمر', to: '/habits' },
  { id: 'cmd:focus', kind: 'command', title: 'ابدأ جلسة تركيز', sub: 'أمر', to: '/focus' },
  { id: 'cmd:today', kind: 'command', title: 'روح للنهاردة', sub: 'تنقل', to: '/today' },
  { id: 'cmd:tasks', kind: 'command', title: 'روح للمهام', sub: 'تنقل', to: '/tasks' },
  { id: 'cmd:money', kind: 'command', title: 'روح للفلوس', sub: 'تنقل', to: '/money' },
  { id: 'cmd:boards', kind: 'command', title: 'روح للبورد', sub: 'تنقل', to: '/boards' },
  { id: 'cmd:notes', kind: 'command', title: 'روح للمعرفة', sub: 'تنقل', to: '/notes' },
  { id: 'cmd:habits', kind: 'command', title: 'روح للعادات', sub: 'تنقل', to: '/habits' },
  { id: 'cmd:calendar', kind: 'command', title: 'روح للتقويم', sub: 'تنقل', to: '/calendar' },
  { id: 'cmd:board', kind: 'command', title: 'بورد جديد', sub: 'أمر', to: '/boards' },
  { id: 'cmd:event', kind: 'command', title: 'موعد جديد', sub: 'أمر', to: '/calendar' }
]

/** Commands first when nothing is typed, then whatever matches best. */
export function searchDocs(query: string, docs: Doc[], limit = 14): Doc[] {
  const cap = Math.max(0, Math.floor(limit) || 0)
  const seen = new Set<string>()
  const unique = docs.filter(d => (seen.has(d.id) ? false : (seen.add(d.id), true)))
  const q = query.trim()
  if (!q) return unique.slice(0, cap)
  const exact = unique
    .map(d => ({ d, s: score(d.title, d.sub, q) }))
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || a.d.title.localeCompare(b.d.title, 'ar'))
    .map(x => x.d)
  if (exact.length >= Math.min(cap, 5)) return exact.slice(0, cap)
  // Typo tolerance as a second pass only (Fuse.js, Apache-2.0): exact Arabic
  // matches always outrank fuzzy ones, and the palette chunk is lazy anyway.
  const seenIds = new Set(exact.map(d => d.id))
  const fuse = new Fuse(unique, {
    keys: [
      { name: 'title', weight: 2, getFn: (d: Doc) => normalize(d.title) },
      { name: 'sub', weight: 1, getFn: (d: Doc) => normalize(d.sub) }
    ],
    threshold: 0.38,
    ignoreLocation: true,
    minMatchCharLength: 2
  })
  const fuzzy = fuse.search(normalize(q)).map(r => r.item).filter(d => !seenIds.has(d.id))
  return [...exact, ...fuzzy].slice(0, cap)
}

export const RECENT_KEY = 'freeway.search.recent'

export function loadRecent(raw: string | null): string[] {
  if (!raw) return []
  try {
    const list = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    const seen = new Set<string>()
    return list
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .filter(x => {
        const key = normalize(x)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .slice(0, 5)
  } catch {
    return []
  }
}

export function pushRecent(list: string[], query: string): string[] {
  const q = query.trim()
  if (!q) return list
  return [q, ...list.filter(x => normalize(x) !== normalize(q))].slice(0, 5)
}

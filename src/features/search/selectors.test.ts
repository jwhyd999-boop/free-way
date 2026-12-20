import { describe, expect, it } from 'vitest'
import { COMMANDS, buildDocs, loadRecent, normalize, pushRecent, score, searchDocs } from './selectors'

describe('normalize', () => {
  it('drops tashkeel and unifies the alef and ya people actually type', () => {
    expect(normalize('أَفْكار')).toBe('افكار')
    expect(normalize('مصطفى')).toBe('مصطفي')
    expect(normalize('  قراءة  ')).toBe('قراءه')
  })
})

describe('score', () => {
  it('ranks an exact hit above a prefix, and a prefix above a mention', () => {
    expect(score('فلوس', '', 'فلوس')).toBe(120)
    expect(score('فلوس الشهر', '', 'فلوس')).toBe(100)
    expect(score('حساب الفلوس', '', 'فلوس')).toBe(80)
    expect(score('مصروف', 'فلوس', 'فلوس')).toBe(30)
    expect(score('مهمة', '', 'فلوس')).toBe(0)
  })

  it('matches a query typed without the hamza', () => {
    expect(score('أفكار', '', 'افكار')).toBeGreaterThan(0)
  })
})

describe('buildDocs', () => {
  const docs = buildDocs({
    tasks: [
      {
        id: 't1',
        title: 'ادفع الكهربا',
        status: 'todo',
        priority: 'med',
        tags: [],
        createdAt: '2026-12-01T00:00:00.000Z'
      } as never,
      { id: 't2', title: 'قديمة', status: 'archived', priority: 'med', tags: [], createdAt: '2026-12-01T00:00:00.000Z' } as never
    ],
    notes: [
      {
        id: 'n1',
        title: 'أفكار الفلوس',
        html: '<p>تقسيم الميزانية</p>',
        tags: [],
        blocks: [],
        icon: '',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z'
      },
      {
        id: 'n2',
        title: '',
        html: '',
        tags: [],
        blocks: [],
        icon: '',
        journalDate: '2026-12-16',
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z'
      }
    ],
    habits: [{ id: 'h1', name: 'مياه', icon: 'water', targetPerWeek: 7, archived: false, createdAt: '2026-12-01T00:00:00.000Z' }],
    txns: []
  })

  it('skips archived tasks and the daily journal', () => {
    expect(docs.map(d => d.id).sort()).toEqual(['habit:h1', 'note:n1', 'task:t1'])
  })

  it('gives a note a title from its text when it has none', () => {
    const blank = buildDocs({
      notes: [
        {
          id: 'n3',
          title: '',
          html: '<p>حاجة سريعة</p>',
          tags: [],
          blocks: [],
          icon: '',
          createdAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z'
        }
      ]
    })
    expect(blank[0].title).toBe('حاجة سريعة')
  })
})

describe('searchDocs', () => {
  const docs = [...COMMANDS, ...buildDocs({ tasks: [{ id: 't1', title: 'ادفع الكهربا', status: 'todo', priority: 'med', tags: [], createdAt: '2026-12-01T00:00:00.000Z' } as never] })]

  it('shows commands first when nothing is typed', () => {
    expect(searchDocs('', docs).slice(0, 3).every(d => d.kind === 'command')).toBe(true)
  })

  it('finds a task by a word in the middle of its title', () => {
    const hits = searchDocs('الكهربا', docs)
    expect(hits[0].id).toBe('task:t1')
  })

  it('finds a command by its Arabic name', () => {
    expect(searchDocs('تركيز', docs)[0].action ?? searchDocs('تركيز', docs)[0].to).toBe('/focus')
  })

  it('returns nothing when nothing matches', () => {
    expect(searchDocs('زززززز', docs)).toHaveLength(0)
  })
})

describe('recent searches', () => {
  it('keeps the newest first, without duplicates, capped at five', () => {
    let list: string[] = []
    for (const q of ['a', 'b', 'c', 'd', 'e', 'f', 'c']) list = pushRecent(list, q)
    expect(list).toEqual(['c', 'f', 'e', 'd', 'b'])
  })

  it('reads back what it wrote and ignores junk', () => {
    expect(loadRecent(JSON.stringify(['x', 1, 'y']))).toEqual(['x', 'y'])
    expect(loadRecent('{nope')).toEqual([])
    expect(loadRecent(null)).toEqual([])
  })
})

describe('search depth', () => {
  it('matches every word of a query, in any order', () => {
    expect(score('ميزانية فلوس آخر الشهر', '', 'الشهر فلوس')).toBeGreaterThan(0)
    expect(score('ميزانية فلوس', '', 'فلوس سفر')).toBe(0)
  })

  it('reads Arabic-Indic digits and Persian letters', () => {
    expect(normalize('غرفة ١٢٣')).toBe('غرفه 123')
    expect(score('كتاب', '', 'کتاب')).toBeGreaterThan(0)
  })

  it('folders are not search results, and task tags are searchable', () => {
    const docs = buildDocs({
      notes: [
        {
          id: 'f1',
          title: 'شغل',
          html: '',
          tags: [],
          blocks: [],
          icon: 'folder',
          createdAt: '',
          updatedAt: ''
        }
      ],
      tasks: [
        {
          id: 't9',
          title: 'ادفع',
          description: 'فاتورة النت',
          status: 'todo',
          priority: 'medium',
          tags: ['بيت'],
          subtasks: [],
          blockedBy: [],
          createdAt: '',
          updatedAt: '',
          order: 0,
          postponeCount: 0
        }
      ]
    })
    expect(docs.map(d => d.id)).toEqual(['task:t9'])
    expect(searchDocs('بيت', docs)[0]?.id).toBe('task:t9')
    expect(searchDocs('النت', docs)[0]?.id).toBe('task:t9')
  })

  it('recent searches dedupe across hamza variants', () => {
    expect(pushRecent(['أفكار'], 'افكار')).toEqual(['افكار'])
    expect(loadRecent(JSON.stringify(['أفكار', 'افكار', 'فلوس']))).toEqual(['أفكار', 'فلوس'])
  })

  it('finds a title through a typo, exact matches first', () => {
    const docs = [
      { id: 'a', kind: 'task' as const, title: 'اجتماع الشغل', sub: 'مهمة' },
      { id: 'b', kind: 'task' as const, title: 'اشتري لبن', sub: 'مهمة' }
    ]
    expect(searchDocs('اجتمااع', docs).map(d => d.id)).toContain('a')
    expect(searchDocs('اجتماع', docs)[0]?.id).toBe('a')
  })

  it('offers the calendar as a command', () => {
    expect(searchDocs('تقويم', COMMANDS).some(d => d.to === '/calendar')).toBe(true)
  })
})

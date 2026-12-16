import { describe, expect, it } from 'vitest'
import { LIMITS, describeBackup, parseBackup } from './backup'

const task = (patch: Record<string, unknown> = {}) => ({
  id: 't1',
  title: 'مهمة',
  status: 'todo',
  priority: 'medium',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...patch
})

const file = (patch: Record<string, unknown> = {}) =>
  JSON.stringify({ version: 2, exportedAt: '2026-12-16T00:00:00.000Z', tasks: [task()], ...patch })

describe('parseBackup', () => {
  it('accepts a well formed file and reports what it holds', () => {
    const r = parseBackup(file({ habits: [{ id: 'h1', name: 'مياه', createdAt: '2026-12-01T00:00:00.000Z' }] }))
    expect(r.ok).toBe(true)
    expect(r.counts.tasks).toBe(1)
    expect(r.counts.habits).toBe(1)
    expect(describeBackup(r)).toContain('1 المهام')
  })

  it('rejects a file that is not JSON, and one that is not an object', () => {
    expect(parseBackup('{oops').errors[0]).toContain('JSON')
    expect(parseBackup('[1,2,3]').ok).toBe(false)
    expect(parseBackup('null').ok).toBe(false)
  })

  it('rejects a row with an unknown status instead of writing it', () => {
    const r = parseBackup(file({ tasks: [task({ status: 'deleted-by-someone' })] }))
    expect(r.ok).toBe(false)
    expect(r.errors.join(' ')).toContain('المهام')
  })

  it('rejects a row with no id', () => {
    expect(parseBackup(file({ tasks: [task({ id: '' })] })).ok).toBe(false)
  })

  it('refuses a text field longer than the cap', () => {
    expect(parseBackup(file({ tasks: [task({ title: 'ا'.repeat(LIMITS.text + 1) })] })).ok).toBe(false)
  })

  it('refuses more rows than the cap', () => {
    const many = Array.from({ length: LIMITS.rows + 1 }, (_, i) => task({ id: `t${i}` }))
    expect(parseBackup(file({ tasks: many })).ok).toBe(false)
  })

  it('drops foreign keys on a row rather than passing them through', () => {
    const r = parseBackup(file({ tasks: [task({ evil: 'rm -rf', isAdmin: true })] }))
    expect(r.ok).toBe(true)
    expect(Object.keys(r.data!.tasks[0])).not.toContain('evil')
    expect(Object.keys(r.data!.tasks[0])).not.toContain('isAdmin')
  })

  it('names tables it does not know instead of importing them', () => {
    const r = parseBackup(file({ secrets: [{ id: 'x' }] }))
    expect(r.ok).toBe(true)
    expect(r.ignored).toEqual(['secrets'])
  })

  it('fills what an older export leaves out', () => {
    const r = parseBackup(file({ tasks: [{ id: 't9', title: 'قديمة', status: 'todo', priority: 'low', createdAt: 'a', updatedAt: 'b' }] }))
    expect(r.ok).toBe(true)
    expect(r.data!.tasks[0].tags).toEqual([])
    expect(r.data!.tasks[0].postponeCount).toBe(0)
  })

  it('stops at eight errors so the screen stays readable', () => {
    const bad = Array.from({ length: 20 }, (_, i) => task({ id: `t${i}`, status: 'nope' }))
    const r = parseBackup(file({ tasks: bad }))
    expect(r.errors.length).toBeLessThanOrEqual(9)
    expect(r.errors.at(-1)).toContain('مشكلة كمان')
  })
})

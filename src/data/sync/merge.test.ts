import { describe, expect, it } from 'vitest'
import { CLOCK_SKEW_MS, decide, reconcile } from './merge'

const NOW = new Date('2026-12-16T10:00:00.000Z')
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString()
const ahead = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString()

describe('decide', () => {
  it('applies a row the device does not have', () => {
    expect(decide({ exists: false }, { updatedAt: ago(5) }, NOW)).toBe('apply')
  })

  it('a tombstone for a row the device never had is a delete, not a write', () => {
    expect(decide({ exists: false }, { updatedAt: ago(5), deleted: true }, NOW)).toBe('delete-local')
  })

  it('applies a newer server row and keeps a newer local one', () => {
    expect(decide({ exists: true, updatedAt: ago(30) }, { updatedAt: ago(5) }, NOW)).toBe('apply')
    expect(decide({ exists: true, updatedAt: ago(5) }, { updatedAt: ago(30) }, NOW)).toBe('keep-local')
  })

  it('keeps the local row when the timestamps match', () => {
    expect(decide({ exists: true, updatedAt: ago(5) }, { updatedAt: ago(5) }, NOW)).toBe('keep-local')
  })

  it('lets a newer tombstone delete the local row, and an older one not', () => {
    expect(decide({ exists: true, updatedAt: ago(30) }, { updatedAt: ago(5), deleted: true }, NOW)).toBe(
      'delete-local'
    )
    expect(decide({ exists: true, updatedAt: ago(5) }, { updatedAt: ago(30), deleted: true }, NOW)).toBe(
      'keep-local'
    )
  })

  it('never lets a device whose clock runs ahead overwrite everyone', () => {
    const badClock = new Date(NOW.getTime() + CLOCK_SKEW_MS + 60_000).toISOString()
    expect(decide({ exists: true, updatedAt: ago(5) }, { updatedAt: badClock }, NOW)).toBe('keep-local')
    expect(decide({ exists: true, updatedAt: ago(5) }, { updatedAt: ahead(4) }, NOW)).toBe('apply')
  })

  it('treats a missing timestamp as the oldest possible value', () => {
    expect(decide({ exists: true }, { updatedAt: ago(1) }, NOW)).toBe('apply')
    expect(decide({ exists: true, updatedAt: ago(1) }, {}, NOW)).toBe('keep-local')
  })
})

describe('reconcile', () => {
  const map = (r: Record<string, unknown>) => ({ id: String(r.id), updatedAt: String(r.updated_at) })

  it('returns the writes and the deletes for a whole table', () => {
    const local = [
      { id: 'a', updatedAt: ago(60) }, // server is newer -> write
      { id: 'b', updatedAt: ago(1) }, // local is newer -> keep
      { id: 'c', updatedAt: ago(60) } // tombstoned on the server -> delete
    ]
    const remote = [
      { id: 'a', updated_at: ago(5) },
      { id: 'b', updated_at: ago(30) },
      { id: 'c', updated_at: ago(5), deleted_at: ago(5) },
      { id: 'd', updated_at: ago(5) }
    ]
    const out = reconcile(local, remote, map, r => r.id, r => r.updatedAt, NOW)
    expect(out.writes.map(w => w.id).sort()).toEqual(['a', 'd'])
    expect(out.deletes).toEqual(['c'])
  })

  it('is a no-op when the server has nothing new', () => {
    const local = [{ id: 'a', updatedAt: ago(1) }]
    const out = reconcile(local, [{ id: 'a', updated_at: ago(30) }], map, r => r.id, r => r.updatedAt, NOW)
    expect(out.writes).toEqual([])
    expect(out.deletes).toEqual([])
  })
})

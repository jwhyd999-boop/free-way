/* ============================================================
   FREE WAY — pull merge decisions
   The rule for one row coming down from the server, as a pure
   function so it can be tested without a database or a network.

   The old behaviour was "the server always wins", which deleted
   work done offline on the phone. This decides by timestamp, and
   refuses to let a device with a broken clock win.
   ============================================================ */

export type MergeDecision = 'apply' | 'keep-local' | 'delete-local'

/** A remote row stamped further ahead than this is treated as a bad clock. */
export const CLOCK_SKEW_MS = 5 * 60_000

const at = (iso?: string): number => {
  if (!iso) return 0
  const t = Date.parse(iso)
  return Number.isNaN(t) ? 0 : t
}

export interface LocalState {
  exists: boolean
  updatedAt?: string
}

export interface RemoteState {
  updatedAt?: string
  /** a tombstone: the row was deleted on the server */
  deleted?: boolean
}

export function decide(local: LocalState, remote: RemoteState, now: Date): MergeDecision {
  if (!local.exists) return remote.deleted ? 'delete-local' : 'apply'

  const l = at(local.updatedAt)
  const r = at(remote.updatedAt)
  const clockAhead = r - now.getTime()

  // a device whose clock runs far ahead must not be able to overwrite everyone else
  if (clockAhead > CLOCK_SKEW_MS) return 'keep-local'

  if (remote.deleted) {
    // deleting is a write like any other: it wins only if it is newer
    return r >= l ? 'delete-local' : 'keep-local'
  }

  return r > l ? 'apply' : 'keep-local'
}

/**
 * Applies the same rule to a whole table: the rows to write locally, and the
 * ids to delete locally because a newer tombstone came down.
 */
export function reconcile<L>(
  localRows: L[],
  remoteRows: Record<string, unknown>[],
  map: (row: Record<string, unknown>) => L,
  idOf: (row: L) => string,
  updatedOf: (row: L) => string | undefined,
  now: Date,
  /** when the local model carries no updatedAt, read the server's stamp off the raw row */
  remoteUpdatedOf?: (raw: Record<string, unknown>) => string | undefined
): { writes: L[]; deletes: string[] } {
  const byId = new Map(localRows.map(r => [idOf(r), r]))
  const writes: L[] = []
  const deletes: string[] = []

  for (const raw of remoteRows) {
    const incoming = map(raw)
    const id = idOf(incoming)
    const existing = byId.get(id)
    const verdict = decide(
      { exists: !!existing, updatedAt: existing ? updatedOf(existing) : undefined },
      { updatedAt: remoteUpdatedOf ? remoteUpdatedOf(raw) : updatedOf(incoming), deleted: !!raw.deleted_at },
      now
    )
    if (verdict === 'apply') writes.push(incoming)
    if (verdict === 'delete-local') deletes.push(id)
  }

  return { writes, deletes }
}

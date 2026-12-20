/* ============================================================
   FREE WAY — the sync queue
   An operation that has not reached the server yet. It lives in
   IndexedDB (not localStorage) with no cap, it remembers how many
   times it failed, and a row the server will never accept is
   buried in a dead-letter store instead of being dropped in
   silence: the old queue deleted rows it could not send, which
   is exactly how a user loses a movement or a note without ever
   seeing an error.
   ============================================================ */
import { db, type SyncJobRow } from '../../core'

export type Job = SyncJobRow

export const jobKey = (table: string, row: Record<string, unknown>): string =>
  `${table}:${String(row.id ?? row.user_id ?? '')}`

/** 0, 2s, 5s, 15s, 1m, 5m, 15m, then every 15 minutes. */
export function backoffMs(attempts: number): number {
  const steps = [0, 2_000, 5_000, 15_000, 60_000, 300_000, 900_000]
  return steps[Math.min(Math.max(attempts, 0), steps.length - 1)]
}

export async function putJob(job: Job): Promise<void> {
  await db.syncQueue.put(job)
}

export async function listDue(now = Date.now()): Promise<Job[]> {
  const all = await db.syncQueue.toArray()
  return all.filter(j => j.nextTry <= now).sort((a, b) => a.nextTry - b.nextTry)
}

export async function allJobs(): Promise<Job[]> {
  return db.syncQueue.toArray()
}

export async function queueSize(): Promise<number> {
  return db.syncQueue.count()
}

export async function dropJob(key: string): Promise<void> {
  await db.syncQueue.delete(key)
}

/** A network or server hiccup: keep the row and try again later. */
export async function retryLater(job: Job, error: string, now = Date.now()): Promise<void> {
  const attempts = job.attempts + 1
  await db.syncQueue.put({
    ...job,
    attempts,
    lastError: error,
    nextTry: now + backoffMs(attempts)
  })
}

/** The server will never accept this row: keep it, out of the way, with the reason. */
export async function bury(job: Job, error: string): Promise<void> {
  await db.syncDead.put({ ...job, lastError: error, buriedAt: new Date().toISOString() })
  await db.syncQueue.delete(job.key)
}

export async function deadLetters(): Promise<Job[]> {
  return db.syncDead.toArray()
}

export async function clearDeadLetters(): Promise<void> {
  await db.syncDead.clear()
}

/** Put refused rows back in the outbox (the user pressed retry). Returns how many. */
export async function requeueDeadLetters(now = Date.now()): Promise<number> {
  const dead = await db.syncDead.toArray()
  for (const job of dead) {
    const { buriedAt: _buriedAt, ...rest } = job
    await db.syncQueue.put({ ...rest, attempts: 0, nextTry: now })
    await db.syncDead.delete(job.key)
  }
  return dead.length
}

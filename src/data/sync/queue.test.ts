import { beforeEach, describe, expect, it } from 'vitest'
import {
  allJobs,
  backoffMs,
  bury,
  deadLetters,
  dropJob,
  jobKey,
  listDue,
  putJob,
  queueSize,
  retryLater,
  clearDeadLetters,
  requeueDeadLetters
} from './queue'

const job = (id: string) => ({
  key: jobKey('tasks', { id }),
  table: 'tasks',
  row: { id },
  onConflict: 'id',
  attempts: 0,
  nextTry: 0
})

beforeEach(async () => {
  await clearDeadLetters()
  for (const j of await allJobs()) await dropJob(j.key)
})

describe('backoffMs', () => {
  it('waits longer after each failure and then stops growing', () => {
    expect(backoffMs(0)).toBe(0)
    expect(backoffMs(1)).toBe(2_000)
    expect(backoffMs(2)).toBe(5_000)
    expect(backoffMs(4)).toBe(60_000)
    expect(backoffMs(99)).toBe(900_000)
  })
})

describe('the outbox', () => {
  it('keeps one job per row: the newest write wins', async () => {
    await putJob(job('t1'))
    await putJob({ ...job('t1'), row: { id: 't1', title: 'أحدث' } })
    expect(await queueSize()).toBe(1)
    const [only] = await allJobs()
    expect(only.row.title).toBe('أحدث')
  })

  it('drops a job only when it was accepted', async () => {
    await putJob(job('t2'))
    await dropJob(jobKey('tasks', { id: 't2' }))
    expect(await queueSize()).toBe(0)
  })

  it('a retry keeps the row and pushes it out of the way, it never disappears', async () => {
    const j = job('t3')
    await putJob(j)
    await retryLater(j, 'network down', 1_000)
    expect(await queueSize()).toBe(1)
    const [kept] = await allJobs()
    expect(kept.attempts).toBe(1)
    expect(kept.lastError).toBe('network down')
    expect(kept.nextTry).toBeGreaterThan(1_000)
    expect(await listDue(1_000)).toHaveLength(0)
    expect(await listDue(kept.nextTry)).toHaveLength(1)
  })

  it('a refused row is buried with its reason, not dropped', async () => {
    const j = job('t4')
    await putJob(j)
    await bury(j, 'null value in column "title"')
    expect(await queueSize()).toBe(0)
    const dead = await deadLetters()
    expect(dead).toHaveLength(1)
    expect(dead[0].lastError).toContain('null value')
    expect(dead[0].buriedAt).toBeTruthy()
  })

  it('has no size cap', async () => {
    for (let i = 0; i < 450; i++) await putJob(job(`bulk-${i}`))
    expect(await queueSize()).toBe(450)
  })
})

describe('requeueDeadLetters', () => {
  it('puts refused rows back in the outbox for a retry', async () => {
    const j = job('t5')
    await putJob(j)
    await bury(j, 'permission denied')
    expect(await queueSize()).toBe(0)
    expect(await requeueDeadLetters()).toBe(1)
    expect(await queueSize()).toBe(1)
    expect(await deadLetters()).toHaveLength(0)
    const [back] = await allJobs()
    expect(back.attempts).toBe(0)
    expect(back.buriedAt).toBeUndefined()
  })
})

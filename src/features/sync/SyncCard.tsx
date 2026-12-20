import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core'
import { Icon } from '../../design/icons'
import { Btn, Card } from '../../design/primitives'
import { flush } from '../../sync'
import { clearDeadLetters, deadLetters, requeueDeadLetters } from '../../data/sync/queue'
import { useToast } from '../../app/toast'
import { useState } from 'react'

export interface SyncState {
  pending: number
  dead: number
  /** the reason the last refused row was refused, for the line under the counts */
  lastError?: string
}

/** Live counts of the outbox: what has not reached the server, and what it refused. */
export function useSyncState(): SyncState | undefined {
  return useLiveQuery(async () => {
    const [pending, dead] = await Promise.all([db.syncQueue.count(), db.syncDead.count()])
    const deadRows = dead ? await deadLetters() : []
    const newest = [...deadRows].sort((a, b) => (b.buriedAt ?? '').localeCompare(a.buriedAt ?? ''))[0]
    return { pending, dead, lastError: newest?.lastError }
  }, [], undefined)
}

/** One line the user can act on, or nothing at all when everything is through. */
export function SyncCard() {
  const state = useSyncState()
  const push = useToast(s => s.push)
  const [busy, setBusy] = useState(false)

  const retry = async () => {
    setBusy(true)
    try {
      // refused rows go back in the outbox first, or retry sends nothing
      const requeued = await requeueDeadLetters()
      await flush()
      push(requeued ? `رجّعت ${requeued} كتابة للطابور وجربت أبعتها` : 'جربت أبعت تاني')
    } finally {
      setBusy(false)
    }
  }

  const clear = async () => {
    await clearDeadLetters()
    push('اتشالت الصفوف اللي السيرفر رفضها')
  }

  const pending = state?.pending ?? 0
  const dead = state?.dead ?? 0

  return (
    <Card className="fw-card fw-sync">
      <div className="fw-sync__row">
        <span className="fw-sync__dot" data-state={dead ? 'bad' : pending ? 'wait' : 'ok'} />
        <span className="fw-sync__t">
          {dead > 0
            ? `${dead} كتابة السيرفر رفضها`
            : pending > 0
              ? `${pending} كتابة لسه في الطابور`
              : 'كل حاجة متزامنة'}
        </span>
      </div>

      {dead > 0 && state?.lastError && <p className="fw-sync__why">{state.lastError}</p>}

      {(pending > 0 || dead > 0) && (
        <div className="fw-inline">
          <Btn kind="primary" onClick={() => void retry()} disabled={busy}>
            <Icon.check size={15} /> جرّب تاني
          </Btn>
          {dead > 0 && (
            <Btn kind="plain" onClick={() => void clear()}>
              شيل المرفوضة
            </Btn>
          )}
        </div>
      )}
    </Card>
  )
}

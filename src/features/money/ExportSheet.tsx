import { useMemo, useState } from 'react'
import { Btn, Chip, Sheet } from '../../design/primitives'
import { shareText } from '../../native'
import { useToast } from '../../app/toast'
import type { MoneyAccount, Txn } from '../../money'
import { egp } from './selectors'
import { RANGE_LABEL, inRange, reportTotals, txnsToCsv, type ReportRange } from './report'

/** Native share sheet inside the app, a file download in a browser. */
const deliver = (csv: string, filename: string) => {
  if (window.FreeWayNative) {
    shareText(csv)
    return
  }
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function ExportSheet({
  open,
  onClose,
  txns,
  accounts
}: {
  open: boolean
  onClose: () => void
  txns: Txn[]
  accounts: MoneyAccount[]
}) {
  const [range, setRange] = useState<ReportRange>('month')
  const push = useToast(s => s.push)
  const rows = useMemo(() => inRange(txns, range, new Date()), [txns, range])
  const totals = useMemo(() => reportTotals(rows), [rows])

  return (
    <Sheet open={open} onClose={onClose} title="تصدير الحركات">
      <div className="fw-chips">
        {(Object.keys(RANGE_LABEL) as ReportRange[]).map(r => (
          <Chip key={r} tone={range === r ? 'gold' : 'plain'} onClick={() => setRange(r)}>
            {RANGE_LABEL[r]}
          </Chip>
        ))}
      </div>

      <div className="fw-export__sum" role="status">
        <span>{totals.count} حركة</span>
        {totals.count > 0 && (
          <span>
            دخل {egp(totals.income)} · مصروف {egp(totals.expense)}
          </span>
        )}
      </div>

      <Btn
        kind="primary"
        className="fw-btn--block"
        disabled={rows.length === 0}
        onClick={() => {
          const day = new Date().toISOString().slice(0, 10)
          deliver(txnsToCsv(rows, accounts), `freeway-money-${range}-${day}.csv`)
          push(window.FreeWayNative ? 'فتحت المشاركة' : 'اتنزل ملف الحركات')
          onClose()
        }}
      >
        {rows.length === 0 ? 'مفيش حركات في المدة دي' : 'صدّر CSV'}
      </Btn>
    </Sheet>
  )
}

import { useMemo, useState } from 'react'
import { Btn, Chip, Sheet } from '../../design/primitives'
import { SAVE_MESSAGE, saveTextFile } from '../../data/saveFile'
import { useToast } from '../../app/toast'
import type { MoneyAccount, Txn } from '../../money'
import { egp } from './selectors'
import { RANGE_LABEL, inRange, reportTotals, txnsToCsv, type ReportRange } from './report'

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
        onClick={async () => {
          const day = new Date().toISOString().slice(0, 10)
          const result = await saveTextFile(`freeway-money-${range}-${day}.csv`, 'text/csv', txnsToCsv(rows, accounts))
          push(SAVE_MESSAGE[result])
          onClose()
        }}
      >
        {rows.length === 0 ? 'مفيش حركات في المدة دي' : 'صدّر CSV'}
      </Btn>
    </Sheet>
  )
}

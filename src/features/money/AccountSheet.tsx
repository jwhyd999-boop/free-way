import { useEffect, useState } from 'react'
import { Btn, Chip, Sheet } from '../../design/primitives'
import { parseSignedAmount, type AccountKind, type MoneyAccount } from '../../money'

const KINDS: { key: AccountKind; label: string }[] = [
  { key: 'cash', label: 'كاش' },
  { key: 'bank', label: 'بنك' },
  { key: 'wallet', label: 'محفظة' }
]

/** Add or edit one account: a name, a kind, and what it started with. */
export function AccountSheet({
  open,
  account,
  onClose,
  onSave,
  onDelete
}: {
  open: boolean
  /** an existing account means edit, nothing means create */
  account?: MoneyAccount
  onClose: () => void
  onSave: (patch: { name: string; kind: AccountKind; start: number }) => void
  onDelete?: () => void
}) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<AccountKind>('cash')
  const [start, setStart] = useState('')

  useEffect(() => {
    if (!open) return
    setName(account?.name ?? '')
    setKind(account?.kind ?? 'cash')
    setStart(account ? String(account.start) : '')
  }, [open, account])

  const save = () => {
    const value = parseSignedAmount(start)
    onSave({ name: name.trim() || KINDS.find(k => k.key === kind)!.label, kind, start: value })
  }

  return (
    <Sheet open={open} onClose={onClose} title={account ? 'تعديل الحساب' : 'حساب جديد'}>
      <input
        className="fw-input"
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="اسم الحساب (مثال: أورنج كاش)"
        aria-label="اسم الحساب"
        autoFocus
      />

      <div className="fw-editor__row">
        <span className="fw-editor__k">النوع</span>
        <div className="fw-chips">
          {KINDS.map(k => (
            <Chip key={k.key} tone={kind === k.key ? 'gold' : 'plain'} onClick={() => setKind(k.key)}>
              {k.label}
            </Chip>
          ))}
        </div>
      </div>

      <div className="fw-editor__row">
        <span className="fw-editor__k">الرصيد الافتتاحي</span>
        <input
          className="fw-input fw-input--sm"
          value={start}
          onChange={e => setStart(e.target.value)}
          placeholder="0"
          inputMode="decimal"
          aria-label="الرصيد الافتتاحي"
          dir="ltr"
        />
      </div>

      <Btn kind="primary" className="fw-btn--block" onClick={save}>
        {account ? 'احفظ التعديل' : 'أضف الحساب'}
      </Btn>

      {account && onDelete && (
        <button type="button" className="fw-link-danger" onClick={onDelete}>
          امسح الحساب (بيمسح حركاته معاه)
        </button>
      )}
    </Sheet>
  )
}

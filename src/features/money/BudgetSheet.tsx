import { useEffect, useState } from 'react'
import { Btn, Chip, Sheet } from '../../design/primitives'
import { EXPENSE_CATS, parseAmount, setBudget, type Budget } from '../../money'
import { egp } from './selectors'

/**
 * Monthly budget per expense category. The bar on the money screen only
 * ever displayed a total; this is where the numbers come from.
 */
export default function BudgetSheet({
  open,
  onClose,
  budgets
}: {
  open: boolean
  onClose: () => void
  budgets: Budget[]
}) {
  const [category, setCategory] = useState(EXPENSE_CATS[0])
  const [amount, setAmount] = useState('')
  const [saving, setSaving] = useState(false)

  const current = budgets.find(b => b.category === category)

  useEffect(() => {
    if (!open) return
    setAmount(current ? String(current.amount) : '')
    // only when the sheet opens or the category changes, not on every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, category])

  const value = parseAmount(amount)

  const save = async (next: number) => {
    if (saving) return
    setSaving(true)
    try {
      await setBudget(category, next)
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="الميزانية الشهرية">
      <div className="fw-chips fw-chips--wrap">
        {EXPENSE_CATS.map(c => (
          <Chip key={c} tone={category === c ? 'gold' : 'plain'} onClick={() => setCategory(c)}>
            {c}
          </Chip>
        ))}
      </div>

      <input
        className="fw-input"
        inputMode="decimal"
        value={amount}
        onChange={e => setAmount(e.target.value)}
        placeholder={`ميزانية ${category} في الشهر`}
        aria-label={`ميزانية ${category} الشهرية`}
        dir="ltr"
      />
      <p className="fw-hint">
        {current
          ? `الحالية ${egp(current.amount)} في الشهر.`
          : 'مفيش ميزانية للتصنيف ده لسه.'}{' '}
        الشريط بيقارن مصروف التصنيفات اللي ليها ميزانية بس.
      </p>

      <Btn
        kind="primary"
        className="fw-btn--block"
        disabled={saving || value <= 0}
        onClick={() => void save(value)}
      >
        احفظ الميزانية
      </Btn>
      {current && (
        <button type="button" className="fw-link-danger" disabled={saving} onClick={() => void save(0)}>
          شيل ميزانية {category}
        </button>
      )}
    </Sheet>
  )
}

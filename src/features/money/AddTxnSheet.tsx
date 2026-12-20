import { useState } from 'react'
import { Btn, Chip, Sheet } from '../../design/primitives'
import { Icon } from '../../design/icons'
import { evalExpr } from '../../money'
import type { MoneyAccount, Txn } from '../../money'
import { CATEGORIES, egp } from './selectors'
import './money.css'

type Kind = 'out' | 'in' | 'move'

const KEYS = ['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', '=', '0', '00', '.', '⌫'] as const

/**
 * The add-movement sheet from the approved design. The keypad is a real
 * calculator: `=` evaluates what was typed, and nothing is saved until the
 * amount parses to something above zero.
 */
export default function AddTxnSheet({
  open,
  onClose,
  accounts,
  onSave
}: {
  open: boolean
  onClose: () => void
  accounts: MoneyAccount[]
  onSave: (t: { kind: Txn['kind']; amount: number; category: string; accountId: string; toAccountId?: string; note?: string }) => Promise<void>
}) {
  const [kind, setKind] = useState<Kind>('out')
  const [raw, setRaw] = useState('')
  const [category, setCategory] = useState(CATEGORIES.out[0])
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '')
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? '')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const amount = evalExpr(raw)
  // accounts arrive from Dexie after the sheet mounts, and one can be deleted
  // while it is open: a selection that no longer exists falls back, never saves
  const exists = (id: string) => accounts.some(a => a.id === id)
  const fromId = exists(accountId) ? accountId : accounts[0]?.id || ''
  const toId = exists(toAccountId) && toAccountId !== fromId
    ? toAccountId
    : accounts.find(a => a.id !== fromId)?.id || fromId
  const canSave = amount > 0 && fromId !== '' && (kind !== 'move' || toId !== fromId)

  const press = (k: string) => {
    if (k === '⌫') return setRaw(r => r.slice(0, -1))
    if (k === '=') return setRaw(String(evalExpr(raw)))
    setRaw(r => {
      if (r.length >= 18) return r
      // one decimal point per number, and an operator replaces a trailing one
      if (k === '.' && /\.[0-9]*$/.test(r)) return r
      if ((k === '+' || k === '-') && /[+-]$/.test(r)) return r.slice(0, -1) + k
      if (r === '0' && k !== '.') return k
      return r + k
    })
  }

  const save = async () => {
    if (!canSave || saving) return
    setSaving(true)
    try {
      await onSave({
        kind,
        amount,
        category: kind === 'move' ? 'تحويل' : category,
        accountId: fromId,
        toAccountId: kind === 'move' ? toId : undefined,
        note: note.trim() || undefined
      })
      setRaw('')
      setNote('')
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="حركة جديدة">
      <div className="fw-seg" role="tablist">
        {(['out', 'in', 'move'] as Kind[]).map(k => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            className={kind === k ? 'on' : undefined}
            onClick={() => {
              setKind(k)
              setCategory(k === 'in' ? CATEGORIES.in[0] : CATEGORIES.out[0])
            }}
          >
            {k === 'out' ? 'مصروف' : k === 'in' ? 'دخل' : 'تحويل'}
          </button>
        ))}
      </div>

      <div className="fw-amt">
        <span className="fw-amt__v fw-num">{raw ? raw : '0'}</span>
        <span className="fw-amt__c">ج.م</span>
      </div>
      <div className="fw-amt__hint">{amount > 0 ? egp(amount) : 'اكتب المبلغ'}</div>

      {kind !== 'move' ? (
        <div className="fw-chips fw-chips--wrap">
          {CATEGORIES[kind].map(c => (
            <Chip key={c} tone={category === c ? 'gold' : 'plain'} onClick={() => setCategory(c)}>
              {c}
            </Chip>
          ))}
        </div>
      ) : null}

      <div className="fw-txnrow">
        <span className="fw-txnrow__k">من</span>
        <select className="fw-input fw-input--sm" value={fromId} onChange={e => setAccountId(e.target.value)} aria-label="الحساب">
          {accounts.map(a => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        {kind === 'move' && (
          <>
            <span className="fw-txnrow__k">إلى</span>
            <select
              className="fw-input fw-input--sm"
              value={toId}
              onChange={e => setToAccountId(e.target.value)}
              aria-label="الحساب المستلم"
            >
              {accounts.map(a => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      <input
        className="fw-input fw-input--sm"
        value={note}
        onChange={e => setNote(e.target.value)}
        placeholder="ملاحظة (اختياري)"
        aria-label="ملاحظة"
      />

      <div className="fw-kb" role="group" aria-label="لوحة الأرقام">
        {KEYS.map(k => (
          <button
            key={k}
            type="button"
            className={`fw-kb__k${k === '=' || k === '+' || k === '-' ? ' is-op' : ''}`}
            onClick={() => press(k)}
            aria-label={k === '⌫' ? 'مسح' : k}
          >
            {k}
          </button>
        ))}
      </div>

      <Btn kind="primary" onClick={() => void save()} disabled={!canSave || saving} className="fw-w-full">
        سجّل الحركة
      </Btn>

      {accounts.length === 0 && (
        <p className="fw-meta fw-txn-empty">
          مفيش حسابات لسه. أضف حساب من الشاشة الأول.
          <Icon.money size={16} />
        </p>
      )}
    </Sheet>
  )
}

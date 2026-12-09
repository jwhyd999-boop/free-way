import { useEffect, useMemo, useState } from 'react'
import {
  moneyDb, balance, totalBalance, monthSummary, byCategory, monthKey, monthLabel, money,
  parseAmount, addAccount, addTxn, removeTxn, EXPENSE_CATS, INCOME_CATS,
  type MoneyAccount, type Txn, type TxnKind
} from '../money'

const ACC_GRAD = [
  'linear-gradient(135deg, #2f6bff 0%, #6a4cff 100%)',
  'linear-gradient(135deg, #00a37a 0%, #2fd0a3 100%)',
  'linear-gradient(135deg, #ff7a45 0%, #ff4d6d 100%)',
  'linear-gradient(135deg, #7b3ff2 0%, #c04bff 100%)'
]

export function Money() {
  const [accounts, setAccounts] = useState<MoneyAccount[]>([])
  const [txns, setTxns] = useState<Txn[]>([])
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const [key, setKey] = useState(monthKey(new Date()))

  const reload = async () => {
    const [a, t] = await Promise.all([moneyDb.accounts.toArray(), moneyDb.txns.toArray()])
    setAccounts(a)
    setTxns(t.sort((x, y) => y.at.localeCompare(x.at)))
    setReady(true)
  }
  useEffect(() => { void reload() }, [])

  const total = useMemo(() => totalBalance(accounts, txns), [accounts, txns])
  const sum = useMemo(() => monthSummary(txns, key), [txns, key])
  const cats = useMemo(() => byCategory(txns, key), [txns, key])
  const monthTxns = useMemo(() => txns.filter(t => monthKey(t.at) === key), [txns, key])
  const accName = (id: string) => accounts.find(a => a.id === id)?.name || '—'

  return (
    <div className="mw">
      <header className="mw-top">
        <div>
          <div className="mw-eyebrow">فلوسك</div>
          <h1 className="mw-h1">الفلوس</h1>
        </div>
        <button className="mw-add-pill" onClick={() => setOpen(true)}>+ حركة</button>
      </header>

      <section className="mw-hero">
        <div className="mw-hero-blob" aria-hidden="true" />
        <div className="mw-hero-label">إجمالي اللي معاك</div>
        <div className="mw-hero-num">{money(total)}<span>ج.م</span></div>
        <div className="mw-hero-row">
          <span className="mw-hero-chip up">دخل {money(sum.income)}</span>
          <span className="mw-hero-chip down">مصروف {money(sum.expense)}</span>
        </div>
        <div className="mw-hero-month">{monthLabel(key)}</div>
      </section>

      {!ready ? null : accounts.length === 0 ? (
        <section className="mw-empty">
          <div className="mw-empty-orb" aria-hidden="true" />
          <div className="mw-empty-title">لسه مفيش حسابات</div>
          <div className="mw-empty-sub">ابدأ بحساب واحد: كاش في الجيب أو حساب في البنك. بعد كده كل حركة بتتسجل عليه.</div>
          <button className="mw-cta" onClick={() => setOpen(true)}>أضف أول حركة</button>
        </section>
      ) : (
        <>
          <div className="mw-acc-row">
            {accounts.map((a, i) => (
              <div key={a.id} className="mw-acc" style={{ background: ACC_GRAD[i % ACC_GRAD.length] }}>
                <div className="mw-acc-name">{a.name}</div>
                <div className="mw-acc-num">{money(balance(a, txns))}<span>ج.م</span></div>
              </div>
            ))}
          </div>

          {cats.length > 0 && (
            <section className="mw-card">
              <div className="mw-card-title">فلوسك راحت فين</div>
              {cats.slice(0, 4).map(c => (
                <div key={c.category} className="mw-cat">
                  <div className="mw-cat-top">
                    <span>{c.category}</span>
                    <span className="mw-cat-num">{money(c.total)}</span>
                  </div>
                  <div className="mw-bar"><i style={{ width: `${Math.max(6, Math.round(c.share * 100))}%` }} /></div>
                </div>
              ))}
            </section>
          )}

          <section className="mw-card">
            <div className="mw-card-title">آخر الحركات</div>
            {monthTxns.length === 0 && <div className="mw-none">مفيش حركات الشهر ده</div>}
            {monthTxns.slice(0, 12).map(t => (
              <div key={t.id} className="mw-row">
                <div className={`mw-dot ${t.kind}`} aria-hidden="true" />
                <div className="mw-row-mid">
                  <div className="mw-row-cat">{t.category}</div>
                  <div className="mw-row-meta">{accName(t.accountId)}{t.note ? ` · ${t.note}` : ''}</div>
                </div>
                <div className={`mw-row-amt ${t.kind}`}>{t.kind === 'in' ? '+' : '−'}{money(t.amount)}</div>
                <button className="mw-row-del" aria-label="حذف" onClick={async () => { await removeTxn(t.id); void reload() }}>×</button>
              </div>
            ))}
          </section>
        </>
      )}

      {open && (
        <AddSheet
          accounts={accounts}
          onClose={() => setOpen(false)}
          onDone={async () => { setOpen(false); await reload() }}
        />
      )}
    </div>
  )
}

function AddSheet({ accounts, onClose, onDone }: { accounts: MoneyAccount[]; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<TxnKind>('out')
  const [amount, setAmount] = useState('')
  const [accId, setAccId] = useState(accounts[0]?.id || '')
  const [newAcc, setNewAcc] = useState('')
  const [cat, setCat] = useState('أكل')
  const [note, setNote] = useState('')
  const cats = kind === 'out' ? EXPENSE_CATS : INCOME_CATS
  const value = parseAmount(amount)
  const canSave = value > 0 && (accId !== '' || newAcc.trim() !== '')

  const save = async () => {
    if (!canSave) return
    let id = accId
    if (!id) id = (await addAccount(newAcc)).id
    const category = cats.includes(cat) ? cat : cats[cats.length - 1]
    await addTxn({ accountId: id, kind, amount: value, category, note: note.trim() || undefined })
    onDone()
  }

  return (
    <div className="mw-sheet-wrap" onClick={onClose}>
      <div className="mw-sheet" onClick={e => e.stopPropagation()}>
        <div className="mw-sheet-grab" aria-hidden="true" />
        <div className="mw-seg">
          <button className={kind === 'out' ? 'on' : ''} onClick={() => { setKind('out'); setCat('أكل') }}>مصروف</button>
          <button className={kind === 'in' ? 'on' : ''} onClick={() => { setKind('in'); setCat('راتب') }}>دخل</button>
        </div>

        <div className="mw-amount">
          <input
            autoFocus inputMode="decimal" placeholder="0"
            value={amount} onChange={e => setAmount(e.target.value)}
            aria-label="المبلغ"
          />
          <span>ج.م</span>
        </div>

        <div className="mw-lbl">الحساب</div>
        {accounts.length === 0 ? (
          <input className="mw-input" placeholder="اسم الحساب (كاش، بنك…)" value={newAcc} onChange={e => setNewAcc(e.target.value)} />
        ) : (
          <div className="mw-chips">
            {accounts.map(a => (
              <button key={a.id} className={`mw-chip ${accId === a.id ? 'on' : ''}`} onClick={() => setAccId(a.id)}>{a.name}</button>
            ))}
            <button className={`mw-chip ghost ${accId === '' ? 'on' : ''}`} onClick={() => setAccId('')}>+ جديد</button>
          </div>
        )}
        {accounts.length > 0 && accId === '' && (
          <input className="mw-input" placeholder="اسم الحساب الجديد" value={newAcc} onChange={e => setNewAcc(e.target.value)} />
        )}

        <div className="mw-lbl">النوع</div>
        <div className="mw-chips">
          {cats.map(c => (
            <button key={c} className={`mw-chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>

        <input className="mw-input" placeholder="ملاحظة (اختياري)" value={note} onChange={e => setNote(e.target.value)} />

        <button className="mw-save" disabled={!canSave} onClick={save}>سجّل</button>
      </div>
    </div>
  )
}

export default Money

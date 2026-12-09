import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  moneyDb, balance, totalBalance, monthSummary, byCategory, monthKey, monthLabel, money,
  evalExpr, parseAmount, addAccount, addTxn, removeTxn, EXPENSE_CATS, INCOME_CATS,
  type MoneyAccount, type Txn, type TxnKind
} from '../money'

const ACC_GRAD = [
  'linear-gradient(135deg, #2f6bff 0%, #6a4cff 100%)',
  'linear-gradient(135deg, #00a37a 0%, #2fd0a3 100%)',
  'linear-gradient(135deg, #ff7a45 0%, #ff4d6d 100%)',
  'linear-gradient(135deg, #7b3ff2 0%, #c04bff 100%)'
]

const ICON_PATH: Record<string, string> = {
  'أكل': 'M6 3v8a2 2 0 0 0 4 0V3M8 11v10M17 3c-1.5 2-2 3.5-2 5.5S16 12 17 12v9',
  'مواصلات': 'M4 16V9l2-4h12l2 4v7M4 16h16M7 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M17 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3',
  'فواتير': 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  'بيت': 'M3 10.5 12 3l9 7.5V21H3z',
  'صحة': 'M12 20s-7-4.5-7-9a4 4 0 0 1 7-2.5A4 4 0 0 1 19 11c0 4.5-7 9-7 9z',
  'تعليم': 'M4 5h7v15H4zM13 5h7v15h-7z',
  'ترفيه': 'M4 5h16v14H4zM10 9l5 3-5 3z',
  'تاني': 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18',
  'راتب': 'M3 8h18v11H3zM9 8V6h6v2M3 13h18',
  'شغل حر': 'M4 6h16v11H4zM9 20h6',
  'هدية': 'M4 9h16v4H4zM5 13h14v8H5zM12 9v12M8.5 9a2.5 2.5 0 1 1 3.5-2.5A2.5 2.5 0 1 1 15.5 9',
  'تحويل': 'M4 8h13l-3-3M20 16H7l3 3'
}

function CatIcon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON_PATH[name] || ICON_PATH['تاني']} />
    </svg>
  )
}

const ymd = (d: Date) => `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`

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

      {open && createPortal(
        <AddSheet
          accounts={accounts}
          onClose={() => setOpen(false)}
          onDone={async () => { setOpen(false); await reload() }}
        />, document.body)}
    </div>
  )
}

const KEYS = ['7', '8', '9', '⌫', '4', '5', '6', '+', '1', '2', '3', '−', '.', '0', '00', '=']

function AddSheet({ accounts, onClose, onDone }: { accounts: MoneyAccount[]; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<TxnKind>('out')
  const [expr, setExpr] = useState('')
  const [accId, setAccId] = useState(accounts[0]?.id || '')
  const [newAcc, setNewAcc] = useState('')
  const [cat, setCat] = useState('أكل')
  const [note, setNote] = useState('')
  const [day, setDay] = useState(ymd(new Date()))
  const sheetRef = useRef<HTMLDivElement>(null)
  useEffect(() => { sheetRef.current?.scrollTo({ top: 0 }) }, [])
  const cats = kind === 'out' ? EXPENSE_CATS : INCOME_CATS

  const value = evalExpr(expr)
  const canSave = value > 0 && (accId !== '' || newAcc.trim() !== '')
  const yesterday = ymd(new Date(Date.now() - 864e5))
  const today = ymd(new Date())

  const tap = (k: string) => {
    if (k === '⌫') { setExpr(e => e.slice(0, -1)); return }
    if (k === '=') { setExpr(e => (evalExpr(e) > 0 ? String(evalExpr(e)) : e)); return }
    setExpr(e => {
      const op = k === '+' ? '+' : k === '−' ? '-' : k
      if (op === '.' || op === '+' || op === '-') {
        const seg = e.split(/[+\-]/).pop() || ''
        if (op === '.' && seg.includes('.')) return e
        if ((op === '+' || op === '-') && (e === '' || /[+\-]$/.test(e))) return e
      }
      if (/[+\-]$/.test(e) && /[+\-]/.test(op) && op !== '.') return e.slice(0, -1) + op
      return (e + op).slice(0, 14)
    })
  }

  const save = async () => {
    if (!canSave) return
    let id = accId
    if (!id) id = (await addAccount(newAcc)).id
    const category = cats.includes(cat) ? cat : cats[cats.length - 1]
    const now = new Date()
    const at = new Date(`${day}T${`${now.getHours()}`.padStart(2, '0')}:${`${now.getMinutes()}`.padStart(2, '0')}:00`).toISOString()
    await addTxn({ accountId: id, kind, amount: value, category, note: note.trim() || undefined, at })
    onDone()
  }

  return (
    <div className="mw-sheet-wrap" onClick={onClose}>
      <div className="mw-sheet" ref={sheetRef} onClick={e => e.stopPropagation()}>
        <div className="mw-sheet-grab" aria-hidden="true" />

        <div className="mw-seg">
          <button className={kind === 'out' ? 'on' : ''} onClick={() => { setKind('out'); setCat('أكل') }}>مصروف</button>
          <button className={kind === 'in' ? 'on' : ''} onClick={() => { setKind('in'); setCat('راتب') }}>دخل</button>
        </div>

        <div className={`mw-amount ${kind}`}>
          <span className="mw-cur">ج.م</span>
          <div className="mw-expr">{expr || '0'}</div>
        </div>

        <div className="mw-days">
          <button className={`mw-day ${day === today ? 'on' : ''}`} onClick={() => setDay(today)}>النهاردة</button>
          <button className={`mw-day ${day === yesterday ? 'on' : ''}`} onClick={() => setDay(yesterday)}>امبارح</button>
          <label className={`mw-day ${day !== today && day !== yesterday ? 'on' : ''}`}>
            تاريخ
            <input type="date" value={day} onChange={e => setDay(e.target.value || today)} />
          </label>
        </div>

        <div className="mw-cats">
          {cats.map(c => (
            <button key={c} className={`mw-catbtn ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>
              <span className="mw-catbtn-ico"><CatIcon name={c} /></span>
              <span className="mw-catbtn-lbl">{c}</span>
            </button>
          ))}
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

        <div className="mw-keys">
          {KEYS.map(k => (
            <button key={k} className={`mw-key ${/[+−=]/.test(k) ? 'op' : ''} ${k === '⌫' ? 'del' : ''}`} onClick={() => tap(k)}>{k}</button>
          ))}
        </div>

        <input className="mw-input" placeholder="ملاحظة (اختياري)" value={note} onChange={e => setNote(e.target.value)} />

        <button className="mw-save" disabled={!canSave} onClick={save}>سجّل</button>
      </div>
    </div>
  )
}

export default Money

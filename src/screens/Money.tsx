import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  moneyDb, balance, totalBalance, sumOf, catsOf, periodTxns, monthKey, monthLabel, money,
  evalExpr, parseAmount, addAccount, addTxn, addMove, removeTxn, updateTxn, parseTags, renameAccount, deleteAccount,
  budgetRows, setBudget,
  EXPENSE_CATS, INCOME_CATS, PERIOD_LABEL,
  type MoneyAccount, type Txn, type TxnKind, type Period, type CatRow, type Budget
} from '../money'

/* FREE WAY is black and gold. No indigo, no violet, no candy gradients. */
const ACC_GRAD = [
  'linear-gradient(160deg, #1A1A1A 0%, #343434 100%)',
  'linear-gradient(160deg, #8C6A1F 0%, #C9A227 100%)',
  'linear-gradient(160deg, #26221C 0%, #5A4A2A 100%)',
  'linear-gradient(160deg, #4A3F2A 0%, #7A6534 100%)'
]

const CAT_COLOR = ['#C9A227', '#2B2B2B', '#8C6A1F', '#6B7A5A', '#B4552D', '#5C5C5C', '#9A8C6A']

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

function Donut({ rows, total }: { rows: CatRow[]; total: number }) {
  const R = 54
  const C = 2 * Math.PI * R
  let off = 0
  return (
    <div className="mw-donut-wrap">
      <svg viewBox="0 0 140 140" className="mw-donut" aria-hidden="true">
        <circle cx="70" cy="70" r={R} fill="none" stroke="rgba(120,120,160,.14)" strokeWidth="17" />
        {rows.slice(0, 7).map((r, i) => {
          const len = total > 0 ? (r.total / total) * C : 0
          const el = (
            <circle
              key={r.category} cx="70" cy="70" r={R} fill="none"
              stroke={CAT_COLOR[i % CAT_COLOR.length]} strokeWidth="17"
              strokeDasharray={`${Math.max(0, len - 2)} ${C - Math.max(0, len - 2)}`}
              strokeDashoffset={-off} strokeLinecap="round" transform="rotate(-90 70 70)"
            />
          )
          off += len
          return el
        })}
      </svg>
      <div className="mw-donut-mid">
        <div className="mw-donut-num">{money(total)}</div>
        <div className="mw-donut-lbl">مصروف</div>
      </div>
    </div>
  )
}

export function Money() {
  const [accounts, setAccounts] = useState<MoneyAccount[]>([])
  const [txns, setTxns] = useState<Txn[]>([])
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState<Txn | null>(null)
  const [accOpen, setAccOpen] = useState<MoneyAccount | null>(null)
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [budgetEdit, setBudgetEdit] = useState<string | null>(null)
  const [period, setPeriod] = useState<Period>('month')
  const key = monthKey(new Date())

  const reload = async () => {
    const [a, t, bg] = await Promise.all([moneyDb.accounts.toArray(), moneyDb.txns.toArray(), moneyDb.budgets.toArray()])
    setAccounts(a)
    setBudgets(bg)
    setTxns(t.sort((x, y) => y.at.localeCompare(x.at)))
    setReady(true)
  }
  useEffect(() => { void reload() }, [])

  const total = useMemo(() => totalBalance(accounts, txns), [accounts, txns])
  const inP = useMemo(() => periodTxns(txns, period), [txns, period])
  const sum = useMemo(() => sumOf(inP), [inP])
  const cats = useMemo(() => catsOf(inP), [inP])
  const accName = (id?: string) => accounts.find(a => a.id === id)?.name || '—'

  return (
    <div className="mw">
      <header className="mw-top">
        <h1 className="mw-h1">الفلوس</h1>
        <button className="mw-add-pill" onClick={() => setOpen(true)}>+ حركة</button>
      </header>

      <section className="mw-hero">
        <div className="mw-hero-blob" aria-hidden="true" />
        <div className="mw-hero-label">إجمالي اللي معاك</div>
        <div className="mw-hero-num">
          <span className="mw-hero-amt" dir="ltr">{money(total)}</span>
          <span className="mw-hero-cur">ج.م</span>
        </div>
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
              <button key={a.id} className="mw-acc" onClick={() => setAccOpen(a)} aria-label={`تفاصيل حساب ${a.name}`} style={{ background: ACC_GRAD[i % ACC_GRAD.length] }}>
                <span className="mw-acc-name">{a.name}</span>
                <span className="mw-acc-num">{money(balance(a, txns))}<span>ج.م</span></span>
              </button>
            ))}
          </div>

          <div className="mw-tabs">
            {(['day', 'week', 'month', 'year'] as Period[]).map(p => (
              <button key={p} className={`mw-tab ${period === p ? 'on' : ''}`} onClick={() => setPeriod(p)}>{PERIOD_LABEL[p]}</button>
            ))}
          </div>

          {cats.length > 0 && (
            <section className="mw-card mw-an">
              <div className="mw-an-body">
                <Donut rows={cats} total={sum.expense} />
                <div className="mw-an-list">
                  {cats.slice(0, 6).map((c, i) => (
                    <div key={c.category} className="mw-an-row">
                      <i className="mw-an-dot" style={{ background: CAT_COLOR[i % CAT_COLOR.length] }} />
                      <span className="mw-an-cat">{c.category}</span>
                      <span className="mw-an-pct">{Math.round(c.share * 100)}%</span>
                      <span className="mw-an-amt">{money(c.total)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          <section className="mw-card">
            <div className="mw-card-title">الميزانية الشهرية</div>
            {budgetRows(cats, budgets).length === 0 ? (
              <button className="mw-chip ghost" onClick={() => setBudgetEdit(EXPENSE_CATS[0])}>حدّد ميزانية لتصنيف</button>
            ) : (
              budgetRows(cats, budgets).map(b => (
                <button key={b.category} className="mw-cat mw-cat-btn" onClick={() => setBudgetEdit(b.category)} aria-label={`ميزانية ${b.category}`}>
                  <div className="mw-cat-top">
                    <span>{b.category}</span>
                    <span className="mw-cat-num">{money(b.spent)} / {money(b.amount)}</span>
                  </div>
                  <span className="mw-bar">
                    <i style={{ width: `${Math.max(4, Math.round(b.share * 100))}%`, background: b.share >= 1 ? 'linear-gradient(90deg,#ff4d6d,#e0355c)' : undefined }} />
                  </span>
                </button>
              ))
            )}
          </section>

          <section className="mw-card">
            <div className="mw-card-title">الحركات</div>
            {inP.length === 0 && <div className="mw-none">مفيش حركات في الفترة دي</div>}
            {inP.slice(0, 14).map(t => (
              <div key={t.id} className="mw-row">
                <button className="mw-row-main" onClick={() => setEdit(t)} aria-label={`تعديل حركة ${t.category}`}>
                <span className={`mw-dot ${t.kind}`} aria-hidden="true" />
                <span className="mw-row-mid">
                  <span className="mw-row-cat">{t.category}</span>
                  <span className="mw-row-meta">
                    {t.kind === 'move' ? `${accName(t.accountId)} ← ${accName(t.toAccountId)}` : accName(t.accountId)}
                    {t.note ? ` · ${t.note}` : ''}
                    {t.tags && t.tags.length ? ` · ${t.tags.map(x => `#${x}`).join(' ')}` : ''}
                  </span>
                </span>
                <span className={`mw-row-amt ${t.kind}`}>
                  {t.kind === 'in' ? '+' : t.kind === 'out' ? '−' : '⇄'}{money(t.amount)}
                </span>
                </button>
                <button className="mw-row-del" aria-label="حذف" onClick={async e => { e.stopPropagation(); await removeTxn(t.id); void reload() }}>×</button>
              </div>
            ))}
          </section>
        </>
      )}

      {budgetEdit && createPortal(
        <BudgetSheet
          category={budgetEdit}
          current={budgets.find(b => b.category === budgetEdit)?.amount || 0}
          onClose={() => setBudgetEdit(null)}
          onDone={async () => { setBudgetEdit(null); await reload() }}
        />, document.body)}

      {accOpen && createPortal(
        <AccountSheet
          account={accOpen}
          txns={txns}
          onClose={() => setAccOpen(null)}
          onDone={async () => { setAccOpen(null); await reload() }}
        />, document.body)}

      {(open || edit) && createPortal(
        <AddSheet
          accounts={accounts}
          initial={edit || undefined}
          onClose={() => { setOpen(false); setEdit(null) }}
          onDone={async () => { setOpen(false); setEdit(null); await reload() }}
        />, document.body)}
    </div>
  )
}

function BudgetSheet({ category, current, onClose, onDone }: { category: string; current: number; onClose: () => void; onDone: () => void }) {
  const [value, setValue] = useState(current ? String(current) : '')
  const [cat, setCat] = useState(category)
  const n = parseAmount(value)
  return (
    <div className="mw-sheet-wrap" onClick={onClose}>
      <div className="mw-sheet mw-sheet-acc" onClick={e => e.stopPropagation()}>
        <div className="mw-sheet-grab" aria-hidden="true" />
        <div className="mw-lbl">ميزانية الشهر للتصنيف</div>
        <div className="mw-chips">
          {EXPENSE_CATS.map(c => (
            <button key={c} className={`mw-chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>
        <input className="mw-input" aria-label="مبلغ الميزانية" inputMode="decimal" placeholder="المبلغ بالجنيه" value={value} onChange={e => setValue(e.target.value)} />
        <button className="mw-save" disabled={n <= 0} onClick={async () => { await setBudget(cat, n); onDone() }}>احفظ الميزانية</button>
        {current > 0 && (
          <button className="mw-chip danger" onClick={async () => { await setBudget(cat, 0); onDone() }}>امسح الميزانية</button>
        )}
      </div>
    </div>
  )
}

function AccountSheet({ account, txns, onClose, onDone }: { account: MoneyAccount; txns: Txn[]; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(account.name)
  const [confirm, setConfirm] = useState(false)
  const mine = txns.filter(t => t.accountId === account.id || t.toAccountId === account.id)
  return (
    <div className="mw-sheet-wrap" onClick={onClose}>
      <div className="mw-sheet mw-sheet-acc" onClick={e => e.stopPropagation()}>
        <div className="mw-sheet-grab" aria-hidden="true" />
        <div className="mw-lbl">اسم الحساب</div>
        <input className="mw-input" aria-label="اسم الحساب" value={name} onChange={e => setName(e.target.value)} />
        <div className="mw-acc-bal">{money(balance(account, txns))}<span>ج.م</span></div>
        <div className="mw-lbl">حركات الحساب ({mine.length})</div>
        <div className="mw-acc-list">
          {mine.length === 0 && <div className="mw-none">مفيش حركات على الحساب ده</div>}
          {mine.slice(0, 30).map(t => (
            <div key={t.id} className="mw-row">
              <div className={`mw-dot ${t.kind}`} aria-hidden="true" />
              <div className="mw-row-mid">
                <div className="mw-row-cat">{t.category}</div>
                <div className="mw-row-meta">{new Date(t.at).toLocaleDateString('ar-EG')}{t.note ? ` · ${t.note}` : ''}</div>
              </div>
              <div className={`mw-row-amt ${t.kind}`}>{t.kind === 'in' ? '+' : t.kind === 'out' ? '−' : '⇄'}{money(t.amount)}</div>
            </div>
          ))}
        </div>
        <button className="mw-save" onClick={async () => { await renameAccount(account.id, name); onDone() }}>احفظ الاسم</button>
        {confirm ? (
          <div className="mw-confirm">
            <span>هتحذف الحساب وكل حركاته. متأكد؟</span>
            <div className="mw-confirm-row">
              <button className="mw-danger" onClick={async () => { await deleteAccount(account.id); onDone() }}>احذف</button>
              <button className="mw-chip" onClick={() => setConfirm(false)}>إلغاء</button>
            </div>
          </div>
        ) : (
          <button className="mw-chip danger" onClick={() => setConfirm(true)}>حذف الحساب</button>
        )}
      </div>
    </div>
  )
}

const KEYS = ['7', '8', '9', '⌫', '4', '5', '6', '+', '1', '2', '3', '−', '.', '0', '00', '=']

function AddSheet({ accounts, initial, onClose, onDone }: { accounts: MoneyAccount[]; initial?: Txn; onClose: () => void; onDone: () => void }) {
  const [kind, setKind] = useState<TxnKind>(initial?.kind || 'out')
  const [expr, setExpr] = useState(initial ? String(initial.amount) : '')
  const [accId, setAccId] = useState(initial?.accountId || accounts[0]?.id || '')
  const [toId, setToId] = useState(initial?.toAccountId || accounts[1]?.id || '')
  const [newAcc, setNewAcc] = useState('')
  const [cat, setCat] = useState(initial?.category || 'أكل')
  const [note, setNote] = useState(initial?.note || '')
  const [tags, setTags] = useState((initial?.tags || []).join('، '))
  const [day, setDay] = useState(initial ? ymd(new Date(initial.at)) : ymd(new Date()))
  const sheetRef = useRef<HTMLDivElement>(null)
  useEffect(() => { sheetRef.current?.scrollTo({ top: 0 }) }, [])

  const cats = kind === 'out' ? EXPENSE_CATS : kind === 'in' ? INCOME_CATS : []
  const value = evalExpr(expr)
  const needsAccount = kind !== 'move'
  const canSave = value > 0 &&
    (kind === 'move'
      ? accId !== '' && toId !== '' && accId !== toId
      : accId !== '' || newAcc.trim() !== '')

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
    const now = new Date()
    const at = new Date(`${day}T${`${now.getHours()}`.padStart(2, '0')}:${`${now.getMinutes()}`.padStart(2, '0')}:00`).toISOString()
    if (kind === 'move') {
      if (initial) await updateTxn({ ...initial, kind: 'move', accountId: accId, toAccountId: toId, amount: value, category: 'تحويل', note: note.trim() || undefined, tags: parseTags(tags), at })
      else await addMove(accId, toId, value, note.trim() || undefined, at)
      onDone()
      return
    }
    let id = accId
    if (!id) id = (await addAccount(newAcc)).id
    const category = cats.includes(cat) ? cat : cats[cats.length - 1]
    if (initial) {
      await updateTxn({ ...initial, accountId: id, toAccountId: undefined, kind, amount: value, category, note: note.trim() || undefined, tags: parseTags(tags), at })
    } else {
      await addTxn({ accountId: id, kind, amount: value, category, note: note.trim() || undefined, tags: parseTags(tags), at })
    }
    onDone()
  }

  return (
    <div className="mw-sheet-wrap" onClick={onClose}>
      <div className="mw-sheet" ref={sheetRef} onClick={e => e.stopPropagation()}>
        <div className="mw-sheet-grab" aria-hidden="true" />

        <div className="mw-seg">
          <button className={kind === 'out' ? 'on' : ''} onClick={() => { setKind('out'); setCat('أكل') }}>مصروف</button>
          <button className={kind === 'in' ? 'on' : ''} onClick={() => { setKind('in'); setCat('راتب') }}>دخل</button>
          <button className={kind === 'move' ? 'on' : ''} onClick={() => { setKind('move'); setCat('تحويل') }}>تحويل</button>
        </div>

        <div className={`mw-amount ${kind}`}>
          <span className="mw-cur">ج.م</span>
          <div className="mw-expr">{expr || '0'}</div>
        </div>

        <div className="mw-days">
          <button className={`mw-day ${day === ymd(new Date()) ? 'on' : ''}`} onClick={() => setDay(ymd(new Date()))}>النهاردة</button>
          <button className={`mw-day ${day === ymd(new Date(Date.now() - 864e5)) ? 'on' : ''}`} onClick={() => setDay(ymd(new Date(Date.now() - 864e5)))}>امبارح</button>
          <label className={`mw-day ${day !== ymd(new Date()) && day !== ymd(new Date(Date.now() - 864e5)) ? 'on' : ''}`}>
            تاريخ
            <input type="date" value={day} onChange={e => setDay(e.target.value || ymd(new Date()))} />
          </label>
        </div>

        {kind !== 'move' && (
          <div className="mw-cats">
            {cats.map(c => (
              <button key={c} className={`mw-catbtn ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>
                <span className="mw-catbtn-ico"><CatIcon name={c} /></span>
                <span className="mw-catbtn-lbl">{c}</span>
              </button>
            ))}
          </div>
        )}

        {kind === 'move' ? (
          <>
            <div className="mw-lbl">من حساب</div>
            <div className="mw-chips">
              {accounts.map(a => (
                <button key={a.id} className={`mw-chip ${accId === a.id ? 'on' : ''}`} onClick={() => { setAccId(a.id); if (a.id === toId) setToId('') }}>{a.name}</button>
              ))}
            </div>
            <div className="mw-lbl">إلى حساب</div>
            <div className="mw-chips">
              {accounts.filter(a => a.id !== accId).map(a => (
                <button key={a.id} className={`mw-chip ${toId === a.id ? 'on' : ''}`} onClick={() => setToId(a.id)}>{a.name}</button>
              ))}
              {accounts.length < 2 && <span className="mw-none">محتاج حسابين على الأقل للتحويل</span>}
            </div>
          </>
        ) : (
          <>
            <div className="mw-lbl">الحساب</div>
            {accounts.length === 0 ? (
              <input className="mw-input" aria-label="اسم الحساب" placeholder="اسم الحساب (كاش، بنك…)" value={newAcc} onChange={e => setNewAcc(e.target.value)} />
            ) : (
              <div className="mw-chips">
                {accounts.map(a => (
                  <button key={a.id} className={`mw-chip ${accId === a.id ? 'on' : ''}`} onClick={() => setAccId(a.id)}>{a.name}</button>
                ))}
                <button className={`mw-chip ghost ${accId === '' ? 'on' : ''}`} onClick={() => setAccId('')}>+ جديد</button>
              </div>
            )}
            {accounts.length > 0 && accId === '' && (
              <input className="mw-input" aria-label="اسم الحساب الجديد" placeholder="اسم الحساب الجديد" value={newAcc} onChange={e => setNewAcc(e.target.value)} />
            )}
          </>
        )}

        <div className="mw-keys">
          {KEYS.map(k => (
            <button key={k} className={`mw-key ${/[+−=]/.test(k) ? 'op' : ''} ${k === '⌫' ? 'del' : ''}`} onClick={() => tap(k)}>{k}</button>
          ))}
        </div>

        <input className="mw-input" aria-label="ملاحظة" placeholder="ملاحظة (اختياري)" value={note} onChange={e => setNote(e.target.value)} />
        <input className="mw-input" aria-label="تاجات" placeholder="تاجات، بفاصلة (اختياري)" value={tags} onChange={e => setTags(e.target.value)} />

        <button className="mw-save" disabled={!canSave} onClick={save}>{initial ? 'احفظ التعديل' : 'سجّل'}</button>
      </div>
    </div>
  )
}

export default Money

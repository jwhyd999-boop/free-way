import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import '../money2.css'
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

/** 30-day cumulative balance line, as an SVG path in a 322x64 box. null when there is nothing to draw. */
function sparkPath(txns: Txn[], days: number): { line: string; x: number; y: number } | null {
  if (!txns.length) return null
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1)
  const buckets = new Array(days).fill(0)
  for (const t of txns) {
    const d = new Date(t.at)
    const idx = Math.floor((d.getTime() - start.getTime()) / 86400000)
    if (idx < 0 || idx >= days) continue
    if (t.kind === 'in') buckets[idx] += t.amount
    else if (t.kind === 'out') buckets[idx] -= t.amount
  }
  const pts: number[] = []
  let run = 0
  for (const b of buckets) { run += b; pts.push(run) }
  const min = Math.min(...pts, 0)
  const max = Math.max(...pts, 0)
  const span = max - min || 1
  const W = 322, H = 64, pad = 8
  const xy = pts.map((v, i) => [(i / (days - 1)) * W, H - pad - ((v - min) / span) * (H - pad * 2)] as [number, number])
  const line = xy.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
  const last = xy[xy.length - 1]
  return { line, x: Math.min(W - 6, last[0]), y: last[1] }
}

const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']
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

  /* ---------- derived values for the approved design ---------- */
  const monthIn = useMemo(() => txns.filter(t => monthKey(new Date(t.at)) === key), [txns, key])
  const mSum = useMemo(() => sumOf(monthIn), [monthIn])
  const net = mSum.income - mSum.expense
  const deltaPct = mSum.income > 0 ? (net / mSum.income) * 100 : 0
  const spark = useMemo(() => sparkPath(txns, 30), [txns])
  const budget = budgetRows(cats, budgets)
  const budgetTotal = budgets.reduce((n, b) => n + (b.amount || 0), 0)
  const spent = mSum.expense
  const left = Math.max(0, budgetTotal - spent)
  const daysLeft = useMemo(() => {
    const d = new Date()
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    return Math.max(0, last - d.getDate())
  }, [])
  const empty = ready && accounts.length === 0 && txns.length === 0
  const accKind = (a: MoneyAccount) => (a.kind === 'bank' ? 'bank' : a.kind === 'wallet' ? 'phone' : 'cash')
  const accColor = (a: MoneyAccount) =>
    a.kind === 'bank' ? { bg: 'rgba(240,190,114,.14)', fg: '#F0BE72' }
      : a.kind === 'wallet' ? { bg: 'rgba(143,166,255,.14)', fg: '#8FA6FF' }
        : { bg: 'rgba(87,221,166,.14)', fg: '#57DDA6' }
  const when = (iso: string) => {
    const d = new Date(iso)
    const today = new Date()
    const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
    const yest = new Date(today.getTime() - 86400000)
    const time = d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })
    if (same(d, today)) return `النهاردة ${time}`
    if (same(d, yest)) return `أمس ${time}`
    return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })
  }

  return (
    <div className={`mw2${empty ? ' emptyx' : ''}`}>
      <div className="phone">
        <div className="scroll">
          <div className="hdr">
            <div className="hdr-r">
              <div className="brand">
                <svg className="ic" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M9 7h8v8" /></svg>
              </div>
              <div><div className="k">FREE WAY</div><div className="h1">الفلوس</div></div>
            </div>
            <button className="pill" onClick={() => setPeriod(p => (p === 'month' ? 'year' : 'month'))}>
              {monthLabel(key)}
              <svg className="ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9.5l6 6 6-6" /></svg>
            </button>
          </div>

          <div className="glass hero">
            <div className="hero-top">
              <div className="lbl">إجمالي الرصيد</div>
              <div className="eye">
                <svg className="ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2.8 12S6.2 6.4 12 6.4 21.2 12 21.2 12 17.8 17.6 12 17.6 2.8 12 2.8 12Z" /><circle cx="12" cy="12" r="2.6" /></svg>
              </div>
            </div>
            <div className="bal">
              <span className={`num${empty ? ' zero' : ''}`} dir="ltr">{empty ? '0.00' : money(total)}</span>
              <span className="cur">ج.م</span>
              {!empty && mSum.income > 0 && (
                <span className="delta">
                  <svg className="ic" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" /></svg>
                  {Math.abs(deltaPct).toFixed(1)}%
                </span>
              )}
            </div>
            <svg className="chart" viewBox="0 0 322 64" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="m2ag" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#F3C57E" stopOpacity="0.34" />
                  <stop offset="0.6" stopColor="#E8A94F" stopOpacity="0.10" />
                  <stop offset="1" stopColor="#E8A94F" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="m2lg" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#D79A46" stopOpacity="0.35" />
                  <stop offset="0.45" stopColor="#F0BE72" />
                  <stop offset="1" stopColor="#FFE9C6" />
                </linearGradient>
                <linearGradient id="m2eg" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#F0BE72" stopOpacity="0" />
                  <stop offset="0.5" stopColor="#F0BE72" stopOpacity="0.5" />
                  <stop offset="1" stopColor="#F0BE72" stopOpacity="0" />
                </linearGradient>
              </defs>
              {spark ? (
                <>
                  <path d={`${spark.line} L 322.00 64 L 0.00 64 Z`} fill="url(#m2ag)" />
                  <path d={spark.line} stroke="url(#m2lg)" strokeWidth="2" strokeLinecap="round" />
                  <circle cx={spark.x} cy={spark.y} r="9" fill="#F3C57E" opacity="0.12" />
                  <circle cx={spark.x} cy={spark.y} r="3" fill="#FFEBCB" />
                </>
              ) : (
                <path d="M0 48.2 C 60 48.2 100 41.3 155 44.7 C 210 47.3 250 41.3 310 43.0" stroke="url(#m2eg)" strokeWidth="1.6" strokeDasharray="5 7" strokeLinecap="round" />
              )}
            </svg>
            {!spark && <div className="chart-hint">أول حركة هترسم أول نقطة هنا</div>}
            <div className="hero-foot">
              <div className="cell"><div className="k">دخل الشهر</div><b style={{ color: '#57DDA6' }}><span className="n2">{money(mSum.income)}</span></b></div>
              <div className="vr" />
              <div className="cell"><div className="k">مصروف الشهر</div><b><span className="n2">{money(mSum.expense)}</span></b></div>
              <div className="vr" />
              <div className="cell"><div className="k">الصافي</div><b><span className="n2">{net < 0 ? '−' : '+'}{money(Math.abs(net))}</span></b></div>
            </div>
          </div>

          <div className="shead">
            <div className="t">حساباتي</div>
            <button className="l" onClick={() => setOpen(true)}>
              إضافة
              <svg className="ic" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </div>

          {accounts.length === 0 ? (
            <button className="acc-empty" onClick={() => setOpen(true)}>
              <div className="ic-w">
                <svg className="ic" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6.5" width="18" height="11" rx="3" /><circle cx="12" cy="12" r="2.6" /></svg>
              </div>
              <div><div className="n">ضيف حسابك الأول</div><div className="s">كاش، بنك، أو محفظة موبايل</div></div>
            </button>
          ) : (
            <div className="accs">
              {accounts.map(a => {
                const c = accColor(a)
                return (
                  <button key={a.id} className="acc" onClick={() => setAccOpen(a)} aria-label={`تفاصيل حساب ${a.name}`}>
                    <div className="ic-w" style={{ background: c.bg, color: c.fg }}>
                      <svg className="ic" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        {accKind(a) === 'bank'
                          ? <><path d="M3.6 9.4 12 4.4l8.4 5" /><path d="M5.6 9.8v8.4M10 9.8v8.4M14 9.8v8.4M18.4 9.8v8.4M3.6 19.6h16.8" /></>
                          : accKind(a) === 'phone'
                            ? <><rect x="7" y="3" width="10" height="18" rx="2.6" /><path d="M11 18.2h2" /></>
                            : <><rect x="3" y="6.5" width="18" height="11" rx="3" /><circle cx="12" cy="12" r="2.6" /></>}
                      </svg>
                    </div>
                    <div className="n">{a.name}</div>
                    <div className="v"><span className="n2" dir="ltr">{money(balance(a, txns))}</span></div>
                  </button>
                )
              })}
            </div>
          )}

          {budgetTotal > 0 && (
            <>
              <div className="shead">
                <div className="t">ميزانية {monthLabel(key).split(' ')[0]}</div>
                <button className="l" onClick={() => setBudgetEdit(EXPENSE_CATS[0])}>
                  تعديل
                  <svg className="ic" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                </button>
              </div>
              <div className="glass bud">
                <div className="bud-top">
                  <div><div className="l">المصروف</div><div className="v"><span className="n2" dir="ltr">{money(spent)}</span> <span>ج.م</span></div></div>
                  <div style={{ textAlign: 'left' }}><div className="l">المتبقي</div><div className="v" style={{ color: '#F0BE72' }}><span className="n2" dir="ltr">{money(left)}</span> <span>ج.م</span></div></div>
                </div>
                <div className="bar"><i style={{ width: `${Math.min(100, Math.round((spent / budgetTotal) * 100))}%` }} /></div>
                <div className="bud-foot"><span>من أصل {money(budgetTotal)} ج.م</span><span>{daysLeft} يوم باقي في الشهر</span></div>
                {budget.length > 0 && (
                  <div className="crow">
                    {budget.slice(0, 3).map((b, i) => (
                      <button key={b.category} className="cpill" onClick={() => setBudgetEdit(b.category)}>
                        <i className="dot" style={{ background: ['#F0BE72', '#8FA6FF', '#57DDA6'][i % 3] }} />
                        {b.category} <b>{money(b.spent)}</b>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          <div className="shead">
            <div className="t">آخر الحركات</div>
            <button className="l" onClick={() => setOpen(true)}>
              الكل
              <svg className="ic" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </div>

          {inP.length === 0 ? (
            <div className="emptywrap">
              <div className="orb">
                <svg className="ic" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3.4" y="6.4" width="17.2" height="11.2" rx="3.2" /><path d="M3.4 9.6h11.2a2.6 2.6 0 0 1 0 5.2H3.4" /></svg>
              </div>
              <div className="etitle">{accounts.length ? 'مفيش حركات في الفترة دي' : 'لسه مفيش حركات'}</div>
              <div className="esub">{accounts.length ? 'غيّر الفترة من فوق، أو سجّل حركة جديدة.' : 'سجّل أول مصروف أو دخل، وهنبدأ نرسم لك صورة كاملة لفلوسك.'}</div>
              <button className="btn" onClick={() => setOpen(true)}>
                <svg className="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5.5v13M5.5 12h13" /></svg>
                سجّل أول حركة
              </button>
            </div>
          ) : (
            <div className="glass card">
              {inP.slice(0, 12).map(t => {
                const tone = t.kind === 'in' ? { bg: 'rgba(87,221,166,.13)', fg: '#57DDA6' }
                  : t.kind === 'move' ? { bg: 'rgba(143,166,255,.13)', fg: '#8FA6FF' }
                    : { bg: 'rgba(240,190,114,.13)', fg: '#F0BE72' }
                return (
                  <button key={t.id} className="row" onClick={() => setEdit(t)} aria-label={`تعديل حركة ${t.category}`}>
                    <div className="chip" style={{ background: tone.bg, color: tone.fg }}>
                      <svg className="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICON_PATH[t.category] || ICON_PATH['تاني']} /></svg>
                    </div>
                    <div className="mid">
                      <div className="n">{t.category}</div>
                      <div className="s">
                        {t.kind === 'move' ? `${accName(t.accountId)} ← ${accName(t.toAccountId)}` : accName(t.accountId)} · {when(t.at)}
                        {t.note ? ` · ${t.note}` : ''}
                      </div>
                    </div>
                    <div className={`amt ${t.kind === 'in' ? 'pos' : 'neg'}`}>
                      <span className="n2" dir="ltr">{t.kind === 'in' ? '+' : t.kind === 'out' ? '-' : ''}{money(t.amount)}</span><small>ج.م</small>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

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

  const accName = accounts.find(a => a.id === accId)?.name || newAcc.trim() || 'الحساب'
  const toName = accounts.find(a => a.id === toId)?.name || ''
  const hint = value <= 0
    ? 'اكتب المبلغ'
    : kind === 'move'
      ? `من «${accName}» إلى «${toName || '—'}»`
      : kind === 'out'
        ? `هيتخصم من «${accName}»`
        : `هيتضاف على «${accName}»`

  return (
    <div className="mw2sheet" onClick={onClose}>
      <div className="scrim" />
      <div className="sheet" onClick={e => e.stopPropagation()}>
        <div className="handle" />
        <div className="sh-top">
          <div className="t">{initial ? 'تعديل حركة' : 'حركة جديدة'}</div>
          <div className="xbtn" onClick={onClose}>
            <svg className="ic" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
          </div>
        </div>

        <div className="seg">
          <div className={kind === 'out' ? 'on' : ''} onClick={() => { setKind('out'); setCat('أكل') }}>
            <svg className="ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" /></svg> مصروف
          </div>
          <div className={kind === 'in' ? 'on' : ''} onClick={() => { setKind('in'); setCat('راتب') }}>
            <svg className="ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M6.5 13.5 12 19l5.5-5.5" /></svg> دخل
          </div>
          <div className={kind === 'move' ? 'on' : ''} onClick={() => { setKind('move'); setCat('تحويل') }}>
            <svg className="ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9h13l-3.4-3.4M20 15H7l3.4 3.4" /></svg> تحويل
          </div>
        </div>

        <div className="amount">
          <div className="v">
            <b>{expr ? expr.replace(/[+\-]/g, m => (m === '-' ? '−' : '+')) : '0'}</b>
            <i className="caret" />
            <span>ج.م</span>
          </div>
          <div className="hint">{hint}</div>
        </div>

        {kind !== 'move' && (
          <div className="chips">
            {cats.map(c => (
              <div key={c} className={`cchip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>
                <svg className="ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{CAT_PATH[c] || CAT_PATH['تاني']}</svg>
                <span>{c}</span>
              </div>
            ))}
          </div>
        )}

        <div className="meta">
          <div className="mpill dpill">
            <svg className="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="4" /><path d="M8 3.2v3.4M16 3.2v3.4M3.5 10h17" /></svg>
            <span>{day === ymd(new Date()) ? 'النهاردة' : day === ymd(new Date(Date.now() - 864e5)) ? 'امبارح' : `${+day.slice(8, 10)} ${MONTHS[+day.slice(5, 7) - 1]}`}</span>
            <input type="date" aria-label="التاريخ" value={day} onChange={e => setDay(e.target.value || ymd(new Date()))} />
          </div>
          <div className="mpill">
            <svg className="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="6.5" width="18" height="11" rx="3" /><circle cx="12" cy="12" r="2.6" /></svg>
            <select aria-label="الحساب" value={accId} onChange={e => setAccId(e.target.value)}>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              <option value="">+ حساب جديد</option>
            </select>
          </div>
          {kind === 'move' && (
            <div className="mpill">
              <svg className="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9h13l-3.4-3.4M20 15H7l3.4 3.4" /></svg>
              <select aria-label="إلى حساب" value={toId} onChange={e => setToId(e.target.value)}>
                {accounts.filter(a => a.id !== accId).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          )}
          <div className="mpill">
            <svg className="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 4.4h9.2L19 8.2V19a1.6 1.6 0 0 1-1.6 1.6H6A1.6 1.6 0 0 1 4.4 19V6A1.6 1.6 0 0 1 6 4.4Z" /><path d="M8.4 11.5h7.2M8.4 15h4.6" /></svg>
            <input aria-label="ملاحظة" placeholder="ملاحظة" value={note} onChange={e => setNote(e.target.value)} />
          </div>
        </div>

        {accId === '' && (
          <div className="meta">
            <div className="mpill" style={{ flex: 1 }}>
              <input aria-label="اسم الحساب الجديد" placeholder="اسم الحساب الجديد" value={newAcc} onChange={e => setNewAcc(e.target.value)} />
            </div>
          </div>
        )}

        <div className="pad">
          {KEYS.map(k => (
            <div key={k} className={`key ${/[+−]/.test(k) ? 'op' : ''} ${k === '=' ? 'eq' : ''}`} onClick={() => tap(k)}>{k}</div>
          ))}
        </div>

        <button className="save" disabled={!canSave} onClick={save}>
          {initial ? 'احفظ التعديل' : kind === 'move' ? 'سجّل التحويل' : 'سجّل الحركة'}
        </button>
      </div>
    </div>
  )
}


const CAT_PATH: Record<string, ReactNode> = {
  'أكل': <><path d="M6 3.5v7a2.5 2.5 0 0 0 5 0v-7M8.5 10.5V20.5" /><path d="M16.5 3.5c1.6 1.4 2.4 3 2.4 4.9 0 1.6-.8 2.6-2.4 3.1v9" /></>,
  'مواصلات': <><path d="M4 16.5v-3l1.9-4.4A2.4 2.4 0 0 1 8.1 7.6h7.8a2.4 2.4 0 0 1 2.2 1.5L20 13.5v3" /><path d="M4 13.5h16" /><circle cx="7.2" cy="17.6" r="1.7" /><circle cx="16.8" cy="17.6" r="1.7" /></>,
  'فواتير': <><path d="M13.4 3 6.2 13.1h4.3l-1 7.9 7.3-10.3h-4.4l1-7.7Z" /></>,
  'بيت': <><path d="M3.6 9.4 12 4.4l8.4 5" /><path d="M5.6 9.8v8.4M10 9.8v8.4M14 9.8v8.4M18.4 9.8v8.4M3.6 19.6h16.8" /></>,
  'صحة': <><path d="M12 20.2s-7.6-4.6-7.6-9.6A4.2 4.2 0 0 1 12 8.1a4.2 4.2 0 0 1 7.6 2.5c0 5-7.6 9.6-7.6 9.6Z" /></>,
  'تعليم': <><path d="M4 5.5h7.6a2 2 0 0 1 2 2v12a1.6 1.6 0 0 0-1.6-1.6H4Z" /><path d="M20 5.5h-4.4a2 2 0 0 0-2 2v12a1.6 1.6 0 0 1 1.6-1.6H20Z" /></>,
  'ترفيه': <><rect x="3" y="6" width="18" height="12" rx="4" /><path d="M11 9.6l4 2.4-4 2.4Z" /></>,
  'تاني': <><circle cx="6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18" cy="12" r="1.6" /></>,
  'راتب': <><rect x="3" y="6.5" width="18" height="11" rx="3" /><circle cx="12" cy="12" r="2.6" /></>,
  'شغل حر': <><rect x="3" y="7.5" width="18" height="12" rx="3" /><path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5" /></>,
  'هدية': <><rect x="3.5" y="8.5" width="17" height="11.5" rx="2.5" /><path d="M3.5 13h17M12 8.5V20" /><path d="M12 8.5S10.6 4 8.4 4a2.2 2.2 0 0 0 0 4.5ZM12 8.5S13.4 4 15.6 4a2.2 2.2 0 0 1 0 4.5Z" /></>,
  'تحويل': <><path d="M4 9h13l-3.4-3.4M20 15H7l3.4 3.4" /></>,
}

export default Money

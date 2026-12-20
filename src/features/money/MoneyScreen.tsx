import { useMemo, useState } from 'react'
import { Icon } from '../../design/icons'
import { Card, Chip, Empty, Glass, IconBtn, ScreenHead, SectionHead } from '../../design/primitives'
import { useMoney } from '../../data/live'
import { useUi } from '../../app/ui'
import {
  addAccount,
  addMove,
  addTxn,
  deleteAccount,
  restoreAccount,
  updateAccount,
  type MoneyAccount
} from '../../money'
import AddTxnSheet from './AddTxnSheet'
import { AccountSheet } from './AccountSheet'
import ExportSheet from './ExportSheet'
import BudgetSheet from './BudgetSheet'
import PlansSection from './PlansSection'
import { SwipeRow } from '../../design/swipe'
import { useToast } from '../../app/toast'
import { accountRows, budgetState, egp, lastMovements, monthCells, seriesPath, spendSeries } from './selectors'
import './money.css'

const dayLabel = (iso: string): string => {
  const d = new Date(iso)
  const now = new Date()
  const same = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  if (same(d, now)) return 'النهاردة'
  const y = new Date(now)
  y.setDate(y.getDate() - 1)
  if (same(d, y)) return 'امبارح'
  return `${d.getDate()}/${d.getMonth() + 1}`
}

export default function MoneyScreen() {
  const money = useMoney()
  const sheetOpen = useUi(s => s.moneySheet)
  const openSheet = useUi(s => s.openMoneySheet)
  const closeSheet = useUi(s => s.closeMoneySheet)

  const push = useToast(s => s.push)
  const [sheet, setSheet] = useState<{ open: boolean; account?: MoneyAccount }>({ open: false })
  const [exporting, setExporting] = useState(false)
  const [budgeting, setBudgeting] = useState(false)

  const now = useMemo(() => new Date(), [])
  const accounts = money?.accounts ?? []
  const txns = money?.txns ?? []
  const budgets = money?.budgets ?? []

  const cells = useMemo(() => monthCells(accounts, txns, now), [accounts, txns, now])
  const series = useMemo(() => spendSeries(txns, now, 30), [txns, now])
  const path = useMemo(() => seriesPath(series, 100, 100), [series])
  const rows = useMemo(() => accountRows(accounts, txns), [accounts, txns])
  const movements = useMemo(() => lastMovements(txns, accounts, 6), [txns, accounts])
  const budget = useMemo(() => budgetState(budgets, txns, now), [budgets, txns, now])

  const drop = async (account: MoneyAccount) => {
    // deleteAccount returns everything it removed (movements, recurring
    // rules, goals) so undo brings the account back whole
    const removed = await deleteAccount(account.id)
    push('اتمسح الحساب', {
      label: 'تراجع',
      run: () => void restoreAccount(account, removed.txns, removed)
    })
  }

  return (
    <div className="fw-money">
      <ScreenHead
        kicker="FREE WAY"
        title="فلوس"
        trail={
          <div className="fw-inline">
            <IconBtn label="تصدير الحركات" onClick={() => setExporting(true)}>
              <Icon.download size={18} />
            </IconBtn>
            <IconBtn label="حركة جديدة" onClick={openSheet}>
              <Icon.plusSolid size={18} />
            </IconBtn>
          </div>
        }
      />

      <Glass className="fw-bal">
        <div className="fw-bal__top">
          <span className="fw-bal__k">الرصيد</span>
          <Chip tone={cells.net >= 0 ? 'green' : 'red'}>
            {cells.net >= 0 ? '+' : '−'}
            {egp(Math.abs(cells.net))} الشهر ده
          </Chip>
        </div>
        <div className="fw-bal__v fw-num">{egp(cells.balance)}</div>

        {series.some(v => v > 0) ? (
          <svg className="fw-spark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="fw-spark-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--fw-gold)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--fw-gold)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${path} L100 100 L0 100 Z`} fill="url(#fw-spark-fill)" />
            <path d={path} fill="none" stroke="var(--fw-gold)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : (
          <div className="fw-bal__nospark">مفيش مصاريف في آخر ٣٠ يوم</div>
        )}

        <div className="fw-bal__foot">
          <div className="fw-bal__cell">
            <span className="fw-bal__ck">دخل الشهر</span>
            <b className="fw-num">{egp(cells.income)}</b>
          </div>
          <span className="fw-vr" />
          <div className="fw-bal__cell">
            <span className="fw-bal__ck">مصروف الشهر</span>
            <b className="fw-num">{egp(cells.expense)}</b>
          </div>
          <span className="fw-vr" />
          <div className="fw-bal__cell">
            <span className="fw-bal__ck">مصروف النهاردة</span>
            <b className="fw-num">{egp(series[series.length - 1] ?? 0)}</b>
          </div>
        </div>
      </Glass>

      <div className="fw-accs">
        {rows.map(a => {
          const raw = accounts.find(x => x.id === a.id)
          if (!raw) return null
          return (
            <SwipeRow key={a.id} onDelete={() => void drop(raw)} label="امسح الحساب">
              <button type="button" className="fw-acc" onClick={() => setSheet({ open: true, account: raw })}>
                <span className="fw-acc__k">{a.kind}</span>
                <span className="fw-acc__n">{a.name}</span>
                <span className="fw-acc__v fw-num">{egp(a.balance)}</span>
              </button>
            </SwipeRow>
          )
        })}
        <button type="button" className="fw-acc fw-acc--new" onClick={() => setSheet({ open: true })}>
          <Icon.plusSolid size={15} />
          <span className="fw-acc__n">حساب جديد</span>
        </button>
      </div>

      <PlansSection accounts={accounts} txns={txns} recurring={money?.recurring ?? []} goals={money?.goals ?? []} />

      <Card className="fw-budget">
        <div className="fw-budget__top">
          <span className="fw-budget__k">الميزانية الشهرية</span>
          <span className="fw-budget__v fw-num">
            {budget.planned > 0 ? `${egp(budget.spent)} من ${egp(budget.planned)}` : 'لسه ما اتحددتش'}
          </span>
        </div>
        {budget.planned > 0 && (
          <div className="fw-budget__track">
            <span
              className="fw-budget__fill"
              style={{ width: `${budget.pct}%` }}
              data-over={budget.spent > budget.planned ? 'true' : undefined}
            />
          </div>
        )}
        <button type="button" className="fw-budget__act" onClick={() => setBudgeting(true)}>
          {budget.planned > 0 ? 'عدّل الميزانية' : 'حدد ميزانية شهرية'}
        </button>
      </Card>

      <SectionHead title="آخر الحركات" action={<span className="fw-sec__l">{movements.length}</span>} />
      {movements.length === 0 ? (
        <Card>
          <Empty
            icon={<Icon.money size={22} />}
            title="مفيش حركات لسه"
            sub="أول حركة تسجلها هتظهر هنا، والرصيد بيتحدث معاها."
            action={
              <button type="button" className="fw-btn fw-btn--primary" onClick={openSheet}>
                سجّل حركة
              </button>
            }
          />
        </Card>
      ) : (
        <Card className="fw-card fw-mvs">
          {movements.map(m => (
            <div className="fw-mv" key={m.id}>
              <span className={`fw-mv__ic${m.kind === 'in' ? ' is-in' : m.kind === 'move' ? ' is-move' : ''}`}>
                {m.kind === 'in' ? '↓' : m.kind === 'move' ? '⇄' : '↑'}
              </span>
              <span className="fw-mv__tx">
                <span className="fw-mv__tt">{m.title}</span>
                <span className="fw-mv__mm">
                  {m.account} <span className="fw-dot" /> {dayLabel(m.at)}
                </span>
              </span>
              <span className={`fw-mv__v fw-num${m.kind === 'in' ? ' is-in' : ''}`}>
                {m.kind === 'in' ? '+' : m.kind === 'out' ? '−' : ''}
                {egp(m.amount)}
              </span>
            </div>
          ))}
        </Card>
      )}

      <AccountSheet
        open={sheet.open}
        account={sheet.account}
        onClose={() => setSheet({ open: false })}
        onSave={async patch => {
          if (sheet.account) await updateAccount(sheet.account.id, patch)
          else await addAccount(patch.name, patch.kind, patch.start)
          setSheet({ open: false })
        }}
        onDelete={
          sheet.account
            ? () => {
                const account = sheet.account!
                setSheet({ open: false })
                void drop(account)
              }
            : undefined
        }
      />

      <AddTxnSheet
        open={sheetOpen}
        onClose={closeSheet}
        accounts={accounts}
        onSave={async t => {
          if (t.kind === 'move') {
            await addMove(t.accountId, t.toAccountId ?? '', t.amount, t.note)
          } else {
            await addTxn({
              kind: t.kind,
              amount: t.amount,
              category: t.category,
              accountId: t.accountId,
              note: t.note
            })
          }
        }}
      />
      <ExportSheet open={exporting} onClose={() => setExporting(false)} txns={txns} accounts={accounts} />
      <BudgetSheet open={budgeting} onClose={() => setBudgeting(false)} budgets={budgets} />
    </div>
  )
}

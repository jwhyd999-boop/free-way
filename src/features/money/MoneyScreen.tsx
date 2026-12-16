import { useMemo } from 'react'
import { Icon } from '../../design/icons'
import { Card, Chip, Empty, Glass, IconBtn, ScreenHead, SectionHead } from '../../design/primitives'
import { useMoney } from '../../data/live'
import { useUi } from '../../app/ui'
import { addMove, addTxn } from '../../money'
import AddTxnSheet from './AddTxnSheet'
import {
  accountRows,
  budgetState,
  egp,
  lastMovements,
  monthCells,
  seriesPath,
  spendSeries
} from './selectors'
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

  return (
    <div className="fw-money">
      <ScreenHead
        kicker="FREE WAY"
        title="فلوس"
        trail={
          <IconBtn label="حركة جديدة" onClick={openSheet}>
            <Icon.plus size={18} />
          </IconBtn>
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

      {rows.length > 0 && (
        <div className="fw-accs">
          {rows.map(a => (
            <div className="fw-acc" key={a.id}>
              <span className="fw-acc__k">{a.kind}</span>
              <span className="fw-acc__n">{a.name}</span>
              <span className="fw-acc__v fw-num">{egp(a.balance)}</span>
            </div>
          ))}
        </div>
      )}

      {budget.planned > 0 && (
        <Card className="fw-budget">
          <div className="fw-budget__top">
            <span className="fw-budget__k">الميزانية الشهرية</span>
            <span className="fw-budget__v fw-num">
              {egp(budget.spent)} من {egp(budget.planned)}
            </span>
          </div>
          <div className="fw-budget__track">
            <span
              className="fw-budget__fill"
              style={{ width: `${budget.pct}%` }}
              data-over={budget.spent > budget.planned ? 'true' : undefined}
            />
          </div>
        </Card>
      )}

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
    </div>
  )
}

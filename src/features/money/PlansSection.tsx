import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../design/icons'
import { Btn, Card, Chip, SectionHead, Sheet } from '../../design/primitives'
import { DateField } from '../../design/DateField'
import { SwipeRow } from '../../design/swipe'
import { useToast } from '../../app/toast'
import { longDate, ymd } from '../../core'
import {
  EXPENSE_CATS,
  INCOME_CATS,
  parseAmount,
  removeGoal,
  removeRecurring,
  restoreGoal,
  restoreRecurring,
  saveGoal,
  saveRecurring,
  type Goal,
  type MoneyAccount,
  type RecurFreq,
  type Recurring,
  type Txn
} from '../../money'
import { FREQ_LABEL, goalProgress, nextOccurrence, runRecurring } from './recurring'
import { egp } from './selectors'

/* ---------------- recurring movements ---------------- */
function RecurringSheet({
  open,
  rule,
  accounts,
  onClose
}: {
  open: boolean
  rule?: Recurring
  accounts: MoneyAccount[]
  onClose: () => void
}) {
  const [kind, setKind] = useState<'in' | 'out'>('out')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState(EXPENSE_CATS[0])
  const [accountId, setAccountId] = useState('')
  const [freq, setFreq] = useState<RecurFreq>('monthly')
  const [startOn, setStartOn] = useState(ymd(new Date()))
  const [note, setNote] = useState('')
  const [active, setActive] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setKind(rule?.kind ?? 'out')
    setAmount(rule ? String(rule.amount) : '')
    setCategory(rule?.category ?? EXPENSE_CATS[0])
    setAccountId(rule?.accountId ?? accounts[0]?.id ?? '')
    setFreq(rule?.freq ?? 'monthly')
    setStartOn(rule?.startOn ?? ymd(new Date()))
    setNote(rule?.note ?? '')
    setActive(rule?.active ?? true)
  }, [open, rule, accounts])

  const cats = kind === 'out' ? EXPENSE_CATS : INCOME_CATS
  const value = parseAmount(amount)
  const ready = value > 0 && accountId !== ''

  const save = async () => {
    if (!ready || saving) return
    setSaving(true)
    try {
      await saveRecurring({
        id: rule?.id,
        kind,
        amount: value,
        category,
        accountId,
        freq,
        startOn,
        note: note.trim() || undefined,
        active
      })
      // a rule that already started writes its movement now, not at the next app open
      await runRecurring()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={rule ? 'تعديل الحركة المتكررة' : 'حركة متكررة'}>
      <div className="fw-chips">
        <Chip tone={kind === 'out' ? 'gold' : 'plain'} onClick={() => (setKind('out'), setCategory(EXPENSE_CATS[0]))}>
          مصروف
        </Chip>
        <Chip tone={kind === 'in' ? 'gold' : 'plain'} onClick={() => (setKind('in'), setCategory(INCOME_CATS[0]))}>
          دخل
        </Chip>
      </div>
      <input
        className="fw-input"
        inputMode="decimal"
        value={amount}
        onChange={e => setAmount(e.target.value)}
        placeholder="المبلغ"
        aria-label="مبلغ الحركة المتكررة"
      />
      <div className="fw-editor__row">
        <span className="fw-editor__k">التصنيف</span>
        <div className="fw-chips">
          {cats.map(c => (
            <Chip key={c} tone={category === c ? 'gold' : 'plain'} onClick={() => setCategory(c)}>
              {c}
            </Chip>
          ))}
        </div>
      </div>
      <div className="fw-editor__row">
        <span className="fw-editor__k">الحساب</span>
        <div className="fw-chips">
          {accounts.map(a => (
            <Chip key={a.id} tone={accountId === a.id ? 'gold' : 'plain'} onClick={() => setAccountId(a.id)}>
              {a.name}
            </Chip>
          ))}
        </div>
      </div>
      <div className="fw-editor__row">
        <span className="fw-editor__k">كل</span>
        <div className="fw-chips">
          {(Object.keys(FREQ_LABEL) as RecurFreq[]).map(f => (
            <Chip key={f} tone={freq === f ? 'gold' : 'plain'} onClick={() => setFreq(f)}>
              {FREQ_LABEL[f]}
            </Chip>
          ))}
        </div>
      </div>
      <div className="fw-editor__row">
        <span className="fw-editor__k">يبدأ</span>
        <DateField value={startOn} onChange={setStartOn} label="بداية التكرار" />
      </div>
      <input
        className="fw-input"
        value={note}
        onChange={e => setNote(e.target.value)}
        placeholder="ملاحظة (اختياري)"
        aria-label="ملاحظة الحركة المتكررة"
      />
      {rule && (
        <div className="fw-chips">
          <Chip tone={active ? 'green' : 'plain'} onClick={() => setActive(a => !a)}>
            {active ? 'شغالة' : 'موقوفة'}
          </Chip>
        </div>
      )}
      <p className="fw-hint">
        أول ما يجي يوم الحركة بتتسجل لوحدها في الحساب، وبتتحسب في الرصيد والتقارير زي أي حركة. لو التاريخ فات بتتسجل كل
        الأيام اللي فاتت.
      </p>
      <Btn kind="primary" className="fw-btn--block" disabled={!ready || saving} onClick={() => void save()}>
        {rule ? 'احفظ التعديل' : 'أضف الحركة المتكررة'}
      </Btn>
    </Sheet>
  )
}

/* ---------------- goals ---------------- */
function GoalSheet({
  open,
  goal,
  accounts,
  onClose
}: {
  open: boolean
  goal?: Goal
  accounts: MoneyAccount[]
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [accountId, setAccountId] = useState('')
  const [deadline, setDeadline] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(goal?.name ?? '')
    setTarget(goal ? String(goal.target) : '')
    setAccountId(goal?.accountId ?? accounts[0]?.id ?? '')
    setDeadline(goal?.deadline)
  }, [open, goal, accounts])

  const value = parseAmount(target)
  const ready = name.trim() !== '' && value > 0 && accountId !== ''

  const save = async () => {
    if (!ready || saving) return
    setSaving(true)
    try {
      await saveGoal({ id: goal?.id, name: name.trim(), target: value, accountId, deadline })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={goal ? 'تعديل الهدف' : 'هدف جديد'}>
      <input
        className="fw-input"
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="اسم الهدف (مثال: لابتوب)"
        aria-label="اسم الهدف"
        autoFocus
      />
      <input
        className="fw-input"
        inputMode="decimal"
        value={target}
        onChange={e => setTarget(e.target.value)}
        placeholder="المبلغ المطلوب"
        aria-label="المبلغ المطلوب للهدف"
      />
      <div className="fw-editor__row">
        <span className="fw-editor__k">الحساب</span>
        <div className="fw-chips">
          {accounts.map(a => (
            <Chip key={a.id} tone={accountId === a.id ? 'gold' : 'plain'} onClick={() => setAccountId(a.id)}>
              {a.name}
            </Chip>
          ))}
        </div>
      </div>
      <div className="fw-editor__row">
        <span className="fw-editor__k">الموعد</span>
        {deadline ? (
          <div className="fw-editor__line">
            <DateField value={deadline} onChange={setDeadline} label="موعد الهدف" />
            <button
              type="button"
              className="fw-editor__clear"
              onClick={() => setDeadline(undefined)}
              aria-label="شيل موعد الهدف"
            >
              <Icon.close size={15} />
            </button>
          </div>
        ) : (
          <Chip onClick={() => setDeadline(ymd(new Date(Date.now() + 90 * 86400000)))}>حدد موعد</Chip>
        )}
      </div>
      <p className="fw-hint">
        التقدم بيتحسب من رصيد الحساب نفسه. الأحسن تعمل حساب للادخار وتحول عليه، وتقدر تتابع الهدف من غير ما تكتب أي رقم
        بإيدك.
      </p>
      <Btn kind="primary" className="fw-btn--block" disabled={!ready || saving} onClick={() => void save()}>
        {goal ? 'احفظ التعديل' : 'أضف الهدف'}
      </Btn>
    </Sheet>
  )
}

/* ---------------- the section ---------------- */
export default function PlansSection({
  accounts,
  txns,
  recurring,
  goals
}: {
  accounts: MoneyAccount[]
  txns: Txn[]
  recurring: Recurring[]
  goals: Goal[]
}) {
  const push = useToast(s => s.push)
  const [ruleSheet, setRuleSheet] = useState<{ open: boolean; rule?: Recurring }>({ open: false })
  const [goalSheet, setGoalSheet] = useState<{ open: boolean; goal?: Goal }>({ open: false })
  const today = useMemo(() => ymd(new Date()), [])
  const accountName = (id: string) => accounts.find(a => a.id === id)?.name ?? ''

  if (accounts.length === 0) return null

  return (
    <>
      <SectionHead
        title="حركات متكررة"
        action={
          <button type="button" className="fw-sec__l" onClick={() => setRuleSheet({ open: true })}>
            ضيف
          </button>
        }
      />
      {recurring.length === 0 ? (
        <Card className="fw-card fw-plan__empty">
          <span className="fw-meta">إيجار، اشتراك، مرتب: سجّلها مرة والتطبيق يكتبها في ميعادها.</span>
        </Card>
      ) : (
        <Card className="fw-card fw-mvs">
          {recurring.map(r => (
            <SwipeRow
              key={r.id}
              label="اسحب أكتر للحذف"
              onDelete={() => {
                void removeRecurring(r.id).then(row => {
                  if (row) push('اتمسحت الحركة المتكررة', { label: 'تراجع', run: () => void restoreRecurring(row) })
                })
              }}
            >
              <button
                type="button"
                className="fw-mv fw-plan__row"
                onClick={() => setRuleSheet({ open: true, rule: r })}
              >
                <span className={`fw-mv__ic${r.kind === 'in' ? ' is-in' : ''}`}>{r.kind === 'in' ? '↓' : '↑'}</span>
                <span className="fw-mv__tx">
                  <span className="fw-mv__tt">{r.note || r.category}</span>
                  <span className="fw-mv__mm">
                    {FREQ_LABEL[r.freq]} <span className="fw-dot" /> {accountName(r.accountId)}{' '}
                    <span className="fw-dot" /> {r.active ? `الجاية ${longDate(nextOccurrence(r, today))}` : 'موقوفة'}
                  </span>
                </span>
                <span className={`fw-mv__v fw-num${r.kind === 'in' ? ' is-in' : ''}`}>
                  {r.kind === 'in' ? '+' : '−'}
                  {egp(r.amount)}
                </span>
              </button>
            </SwipeRow>
          ))}
        </Card>
      )}

      <SectionHead
        title="أهداف"
        action={
          <button type="button" className="fw-sec__l" onClick={() => setGoalSheet({ open: true })}>
            ضيف
          </button>
        }
      />
      {goals.length === 0 ? (
        <Card className="fw-card fw-plan__empty">
          <span className="fw-meta">حدد مبلغ عايز توصله، وشوف قربت منه قد إيه من رصيد حساب الادخار.</span>
        </Card>
      ) : (
        goals.map(g => {
          const p = goalProgress(g, accounts, txns, today)
          return (
            <SwipeRow
              key={g.id}
              label="اسحب أكتر للحذف"
              onDelete={() => {
                void removeGoal(g.id).then(row => {
                  if (row) push('اتمسح الهدف', { label: 'تراجع', run: () => void restoreGoal(row) })
                })
              }}
            >
              <button
                type="button"
                className="fw-card fw-budget fw-plan__goal"
                onClick={() => setGoalSheet({ open: true, goal: g })}
              >
                <div className="fw-budget__top">
                  <span className="fw-budget__k">{g.name}</span>
                  <span className="fw-budget__v fw-num">
                    {egp(p.saved)} من {egp(p.target)}
                  </span>
                </div>
                <div className="fw-budget__track">
                  <span className="fw-budget__fill" style={{ width: `${p.pct}%` }} />
                </div>
                <span className="fw-meta">
                  {p.reached
                    ? 'وصلت للهدف'
                    : p.perMonth !== undefined
                      ? `فاضل ${egp(p.left)}، يعني ${egp(p.perMonth)} في الشهر لحد ${longDate(g.deadline!)}`
                      : `فاضل ${egp(p.left)}`}
                  {' · '}
                  {accountName(g.accountId) || 'حساب اتمسح'}
                </span>
              </button>
            </SwipeRow>
          )
        })
      )}

      <RecurringSheet
        open={ruleSheet.open}
        rule={ruleSheet.rule}
        accounts={accounts}
        onClose={() => setRuleSheet({ open: false })}
      />
      <GoalSheet
        open={goalSheet.open}
        goal={goalSheet.goal}
        accounts={accounts}
        onClose={() => setGoalSheet({ open: false })}
      />
    </>
  )
}

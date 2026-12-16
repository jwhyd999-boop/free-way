import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../design/icons'
import { useAuth, displayName } from '../../auth'
import { ymd } from '../../core'
import {
  Btn,
  Card,
  Chip,
  Empty,
  Glass,
  IconBtn,
  Ring,
  ScreenHead,
  SectionHead,
  Stat,
  Stats
} from '../../design/primitives'
import { useEvents, useHabits, useHabitLogs, useMoney, useTasks } from '../../data/live'
import { setTaskStatus, toggleHabit } from '../../data/repo'
import { useUi } from '../../app/ui'
import { useSyncState } from '../sync/SyncCard'
import {
  dayLabel,
  dayStats,
  greeting,
  habitsToday,
  moneyToday,
  nextTask,
  timeline,
  timeLabel
} from './selectors'
import './today.css'

const PRIORITY_LABEL: Record<string, string> = {
  critical: 'حرجة',
  high: 'عالية',
  medium: 'متوسطة',
  low: 'منخفضة'
}

const egp = (n: number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(n))

export default function TodayScreen() {
  const navigate = useNavigate()
  const sync = useSyncState()
  const openQuickAdd = useUi(s => s.openQuickAdd)
  const openPalette = useUi(s => s.openPalette)
  const user = useAuth(s => s.user)

  const tasks = useTasks()
  const events = useEvents()
  const habits = useHabits()
  const logs = useHabitLogs()
  const money = useMoney()

  const now = useMemo(() => new Date(), [])
  const day = ymd(now)

  const name = displayName(user?.profile?.name, 'ar', user?.profile?.nameAr)
  const stats = useMemo(() => dayStats(tasks ?? [], now), [tasks, now])
  const next = useMemo(() => nextTask(tasks ?? [], now), [tasks, now])
  const plan = useMemo(() => timeline(tasks ?? [], events ?? [], now), [tasks, events, now])
  const habitRows = useMemo(() => habitsToday(habits ?? [], logs ?? [], now), [habits, logs, now])
  const cash = useMemo(() => moneyToday(money?.accounts ?? [], money?.txns ?? [], now), [money, now])

  const loading = tasks === undefined || events === undefined

  return (
    <div className="fw-today">
      {(sync?.dead ?? 0) > 0 && (
        <button type="button" className="fw-syncbar" onClick={() => navigate('/settings')}>
          {sync!.dead} كتابة السيرفر رفضها — بص على المزامنة
        </button>
      )}

      <ScreenHead
        brand={<Icon.brand size={18} />}
        kicker="FREE WAY"
        title="وقتك في إيدك"
        trail={
          <div className="fw-inline">
            <IconBtn label="بحث" onClick={() => openPalette()}>
              <Icon.search size={18} />
            </IconBtn>
            <IconBtn label="الإعدادات" onClick={() => navigate('/settings')}>
              <Icon.gear size={18} />
            </IconBtn>
          </div>
        }
      />

      <div className="fw-today__hello">
        <h1 className="fw-display">
          {greeting(now)}
          {name ? ` يا ${name}` : ''}
        </h1>
        <p className="fw-meta">
          {dayLabel(now)}
          {stats.remaining > 0 ? ` · ${stats.remaining} مهام النهاردة` : ' · مفيش مهام مستنية النهاردة'}
        </p>
      </div>

      {loading ? (
        <Card className="fw-today__skeleton" aria-busy="true">
          <span className="fw-meta">بجيب بياناتك…</span>
        </Card>
      ) : next ? (
        <Glass className="fw-hero">
          <div className="fw-hero__top">
            <span className="fw-hero__lbl">المهمة الجاية</span>
            <Chip tone="gold">
              {next.dueAt ? timeLabel(next.dueAt) : next.estimateMin ? `${next.estimateMin} دقيقة` : 'مفتوحة'}
            </Chip>
          </div>
          <div className="fw-hero__title">{next.title}</div>
          <div className="fw-hero__meta">
            <Chip>{PRIORITY_LABEL[next.priority] ?? 'متوسطة'}</Chip>
            {next.tags.slice(0, 2).map(tag => (
              <Chip key={tag}>{tag}</Chip>
            ))}
            {next.subtasks.length > 0 && (
              <Chip>
                {next.subtasks.filter(s => s.done).length}/{next.subtasks.length} خطوات
              </Chip>
            )}
          </div>
          <div className="fw-hero__acts">
            <Btn kind="primary" onClick={() => void setTaskStatus(next.id, 'doing')}>
              <Icon.play size={16} />
              ابدأ
            </Btn>
            <Btn kind="ghost" onClick={() => void setTaskStatus(next.id, 'done')}>
              <Icon.check size={16} />
              خلّصتها
            </Btn>
          </div>
        </Glass>
      ) : (
        <Glass className="fw-hero fw-hero--empty">
          <Empty
            icon={<Icon.done size={22} />}
            title="مفيش مهمة مستنية"
            sub="أول ما تضيف مهمة هتلاقيها هنا، مرتبة بالأولوية والوقت."
            action={
              <Btn kind="primary" onClick={() => openQuickAdd()}>
                ضيف مهمة
              </Btn>
            }
          />
        </Glass>
      )}

      <Stats>
        <Stat n={stats.done} k="خلصوا" />
        <Stat n={stats.remaining} k="فاضلين" />
        <Stat n={stats.overdue} k="متأخر" alert={stats.overdue > 0} />
        <Stat n={`${stats.pct}%`} k="إنجاز اليوم" />
      </Stats>

      <SectionHead
        title="خطة النهاردة"
        action={
          <button type="button" className="fw-sec__l" onClick={() => navigate('/calendar')}>
            التقويم
          </button>
        }
      />
      {plan.length === 0 ? (
        <Card>
          <div className="fw-meta">مفيش حاجة متوقّتة النهاردة. المهام اللي ليها وقت بتظهر هنا لوحدها.</div>
        </Card>
      ) : (
        <Card className="fw-plan">
          {plan.map(item => (
            <div className="fw-plan__row" key={item.id}>
              <span className="fw-plan__h fw-num">{timeLabel(item.at)}</span>
              <span className={`fw-plan__bar${item.tone === 'gold' ? ' is-gold' : ''}`} />
              <span className="fw-plan__tx">
                <span className="fw-plan__tt">{item.title}</span>
                <span className="fw-plan__mm">{item.meta}</span>
              </span>
            </div>
          ))}
        </Card>
      )}

      {habitRows.length > 0 && (
        <>
          <SectionHead
            title="العادات"
            action={
              <button type="button" className="fw-sec__l" onClick={() => navigate('/habits')}>
                {habitRows.filter(h => h.done).length} خلصوا النهاردة
              </button>
            }
          />
          <Card>
            <div className="fw-habits">
              {habitRows.map(h => (
                <button
                  key={h.id}
                  type="button"
                  className={`fw-habit${h.done ? ' is-done' : ''}`}
                  onClick={() => void toggleHabit(h.id, day)}
                  aria-pressed={h.done}
                  aria-label={`${h.name}، ${h.done ? 'متعلمة' : 'لسه'}`}
                >
                  <Ring value={h.pct} size={46} label={`${h.name} ${h.pct}%`} />
                  <span className="fw-habit__n">{h.name}</span>
                </button>
              ))}
            </div>
            <div className="fw-habits__legend">الحلقة = نسبة الالتزام في آخر ٧ أيام</div>
          </Card>
        </>
      )}

      <SectionHead
        title="الفلوس"
        action={
          <button type="button" className="fw-sec__l" onClick={() => navigate('/money')}>
            كل الحركات
          </button>
        }
      />
      <Card onClick={() => navigate('/money')} className="fw-cash">
        <span className="fw-cash__ic">
          <Icon.money size={18} />
        </span>
        <span className="fw-cash__tx">
          <span className="fw-cash__k">الرصيد</span>
          <span className="fw-cash__v fw-num">{egp(cash.balance)} ج.م</span>
        </span>
        <span className="fw-cash__sp">
          <span className="fw-cash__k">مصروف النهاردة</span>
          <span className={`fw-cash__v fw-num${cash.spent > 0 ? ' is-out' : ''}`}>{egp(cash.spent)} ج.م</span>
        </span>
      </Card>
    </div>
  )
}

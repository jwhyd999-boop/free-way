import { useMemo, useState, type ComponentType } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../design/icons'
import { Card, Empty, IconBtn, Ring, ScreenHead, SectionHead } from '../../design/primitives'
import { useHabitLogs, useHabits } from '../../data/live'
import { archiveHabit, createHabit, toggleHabit, updateHabit } from '../../data/repo'
import { useToast } from '../../app/toast'
import { ymd, type Habit } from '../../core'
import { HabitSheet } from './HabitSheet'
import { bestStreak, sortHabits, todayTally, weeklyBars } from './selectors'
import './habits.css'

const GLYPH: Record<string, ComponentType<{ size?: number }>> = {
  heart: Icon.heart,
  water: Icon.water,
  book: Icon.book,
  gym: Icon.gym,
  moon: Icon.moon,
  pen: Icon.pen,
  sun: Icon.sun,
  flame: Icon.flame
}

export default function HabitsScreen() {
  const habits = useHabits()
  const logs = useHabitLogs()
  const navigate = useNavigate()
  const push = useToast(s => s.push)
  const now = useMemo(() => new Date(), [])

  const [sheet, setSheet] = useState<{ open: boolean; habit?: Habit }>({ open: false })
  const [week, setWeek] = useState<'week' | 'month'>('week')

  const rows = useMemo(() => sortHabits(habits ?? [], logs ?? [], now), [habits, logs, now])
  const tally = useMemo(() => todayTally(habits ?? [], logs ?? [], now), [habits, logs, now])
  const bars = useMemo(
    () => weeklyBars(habits ?? [], logs ?? [], now, week === 'week' ? 4 : 6),
    [habits, logs, now, week]
  )
  const best = useMemo(() => bestStreak(habits ?? [], logs ?? [], now), [habits, logs, now])
  const day = ymd(now)

  const save = async (patch: { name: string; icon: string; targetPerWeek: number; days: number[] }) => {
    if (sheet.habit) await updateHabit(sheet.habit.id, patch)
    else await createHabit(patch)
    setSheet({ open: false })
  }

  const archive = async () => {
    if (!sheet.habit) return
    const copy = sheet.habit
    await archiveHabit(copy.id)
    setSheet({ open: false })
    push('اتأرشفت العادة', { label: 'تراجع', run: () => void updateHabit(copy.id, { archived: false }) })
  }

  return (
    <div className="fw-habits-screen">
      <ScreenHead
        kicker="FREE WAY"
        title="العادات"
        trail={
          <IconBtn label="التركيز" onClick={() => navigate('/focus')}>
            <Icon.timer size={18} />
          </IconBtn>
        }
      />

      {habits === undefined || logs === undefined ? (
        <Card>
          <span className="fw-meta">بجيب عاداتك…</span>
        </Card>
      ) : rows.length === 0 ? (
        <Empty
          icon={<Icon.heart size={22} />}
          title="مفيش عادات لسه"
          sub="عادة واحدة صغيرة تكفي: علّم عليها كل يوم، والتطبيق يعدّلك الستريك والأسبوع."
          action={
            <button type="button" className="fw-btn fw-btn--primary" onClick={() => setSheet({ open: true })}>
              أضف أول عادة
            </button>
          }
        />
      ) : (
        <>
          <Card className="fw-card fw-hsum">
            <div className="fw-hsum__top">
              <Ring value={tally.total ? Math.round((tally.done / tally.total) * 100) : 0} size={62} width={4.4} label="إنجاز النهاردة" />
              <div className="fw-hsum__txt">
                <div className="fw-hsum__n">
                  {tally.done} من {tally.total}
                </div>
                <div className="fw-hsum__m">خلصت النهاردة</div>
              </div>
              <div className="fw-hsum__streak">
                <Icon.flame size={15} />
                <span>{best}</span>
                <em>أطول ستريك</em>
              </div>
            </div>

            <div className="fw-hsum__switch">
              <button
                type="button"
                className={week === 'week' ? 'on' : ''}
                onClick={() => setWeek('week')}
                aria-pressed={week === 'week'}
              >
                آخر ٤ أسابيع
              </button>
              <button
                type="button"
                className={week === 'month' ? 'on' : ''}
                onClick={() => setWeek('month')}
                aria-pressed={week === 'month'}
              >
                آخر ٦ أسابيع
              </button>
            </div>

            <div className="fw-bars" role="img" aria-label="نسبة الالتزام بالأسبوع">
              {bars.map(b => (
                <div className="fw-bars__col" key={b.label}>
                  <div className="fw-bars__track">
                    <div className="fw-bars__fill" style={{ height: b.pct > 0 ? `${Math.max(6, b.pct)}%` : '0%' }} />
                  </div>
                  <span className="fw-bars__v">{b.pct}%</span>
                  <span className="fw-bars__l">{b.label}</span>
                </div>
              ))}
            </div>
          </Card>

          <SectionHead title="عاداتك" action={<span className="fw-sec__l">{rows.length}</span>} />

          {rows.map(h => {
            const Glyph = GLYPH[h.icon] ?? Icon.heart
            const full = h.weekCount >= h.target
            return (
              <Card key={h.id} className="fw-card fw-hcard">
                <div className="fw-hcard__top">
                  <span className={`fw-hcard__ic${h.doneToday ? ' is-done' : ''}`}>
                    <Glyph size={17} />
                  </span>
                  <button
                    type="button"
                    className="fw-hcard__body"
                    onClick={() => setSheet({ open: true, habit: habits.find(x => x.id === h.id) })}
                    aria-label={`تعديل عادة ${h.name}`}
                  >
                    <span className="fw-hcard__n">{h.name}</span>
                    <span className="fw-hcard__m">
                      {h.weekCount} من {h.target} هذا الأسبوع
                      {h.streak > 0 ? ` · ستريك ${h.streak} يوم` : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`fw-hcard__check${h.doneToday ? ' is-done' : ''}`}
                    onClick={() => void toggleHabit(h.id, day)}
                    aria-pressed={h.doneToday}
                    aria-label={`${h.name} النهاردة`}
                  >
                    <Icon.check size={16} />
                  </button>
                </div>

                <div className="fw-hdots">
                  {h.dots.map(d => (
                    <button
                      key={d.date}
                      type="button"
                      className={`fw-hdot${d.done ? ' is-done' : ''}${d.today ? ' is-today' : ''}${d.future ? ' is-future' : ''}`}
                      onClick={() => void toggleHabit(h.id, d.date)}
                      disabled={d.future}
                      aria-label={`${d.date} ${d.done ? 'متعلمة' : d.future ? 'لسه' : 'فاضية'}`}
                      aria-pressed={d.done}
                    >
                      <span className="fw-hdot__l">{d.letter}</span>
                      <span className="fw-hdot__c" />
                    </button>
                  ))}
                </div>

                {full && <div className="fw-hcard__full">وصلت هدف الأسبوع ✓</div>}
              </Card>
            )
          })}

          <button type="button" className="fw-btn fw-btn--primary fw-btn--block" onClick={() => setSheet({ open: true })}>
            <Icon.plusSolid size={16} /> عادة جديدة
          </button>
        </>
      )}

      <HabitSheet
        open={sheet.open}
        habit={sheet.habit}
        onClose={() => setSheet({ open: false })}
        onSave={patch => void save(patch)}
        onArchive={() => void archive()}
      />
    </div>
  )
}

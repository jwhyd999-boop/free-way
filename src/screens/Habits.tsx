import { useState } from 'react'
import { useApp } from '../store'
import { useT, Sheet, Field, EmptyState, Stagger, StaggerItem } from '../ui'
import { uid, ymd } from '../core'
import { FwIcon, iconName } from '../icons'

export function Habits() {
  const t = useT()
  const { habits, habitLogs, toggleHabit, saveHabit, settings } = useApp()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [target, setTarget] = useState(5)
  const [icon, setIcon] = useState('leaf')

  const day = ymd(new Date())
  const last8: string[] = []
  for (let i = 7; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); last8.push(ymd(d)) }

  const streak = (habitId: string) => {
    let n = 0
    const d = new Date()
    if (!habitLogs.some(l => l.habitId === habitId && l.date === ymd(d))) d.setDate(d.getDate() - 1)
    while (habitLogs.some(l => l.habitId === habitId && l.date === ymd(d))) { n++; d.setDate(d.getDate() - 1) }
    return n
  }
  const weekCount = (habitId: string) => last8.filter(d => habitLogs.some(l => l.habitId === habitId && l.date === d)).length

  const add = async () => {
    if (!name.trim()) return
    await saveHabit({ id: uid(), name: name.trim(), icon, targetPerWeek: target, archived: false, createdAt: new Date().toISOString() })
    setName(''); setOpen(false)
  }

  return (
    <div>
      <div className="hello" style={{ marginBottom: 14 }}>
        <h1>{t('habits')}</h1>
        <p>{settings.lang === 'ar' ? 'علّم على كل يوم بتعمله فيه' : 'Check off every day you do it'}</p>
      </div>

      <Stagger>
      {habits.filter(h => !h.archived).map(h => {
        const doneToday = habitLogs.some(l => l.habitId === h.id && l.date === day)
        const wc = weekCount(h.id)
        return (
          <StaggerItem key={h.id} className="card">
            <div className="h-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <div className={'habit-dot' + (doneToday ? ' on' : '')}><FwIcon name={iconName(h.icon)} size={17} /></div>
                <div>
                  <h3>{h.name}</h3>
                  <div className="muted">{wc}/{h.targetPerWeek} {settings.lang === 'ar' ? 'هذا الأسبوع' : 'this week'} · {t('streak')} {streak(h.id)} {t('days')}</div>
                </div>
              </div>
              <button className={'btn sm ' + (doneToday ? 'primary' : '')} onClick={() => toggleHabit(h.id)}>
                {doneToday ? <><FwIcon name="check" size={14} /> {t('done')}</> : t('done')}
              </button>
            </div>
            <div style={{ display: 'flex', gap: 5, marginTop: 10 }}>
              {last8.map(d => (
                <button key={d} onClick={() => toggleHabit(h.id, d)}
                  style={{
                    flex: 1, height: 26, borderRadius: 'var(--r-8)', border: 0,
                    background: habitLogs.some(l => l.habitId === h.id && l.date === d) ? 'var(--accent)' : 'var(--surface-2)'
                  }} aria-label={d} />
              ))}
            </div>
          </StaggerItem>
        )
      })}
      </Stagger>
      {!habits.length && (
        <EmptyState
          icon="habits"
          title={settings.lang === 'ar' ? 'لسه مفيش عادة' : 'No habits yet'}
          hint={settings.lang === 'ar' ? 'اختار حاجة صغيرة تعملها كل يوم، والتطبيق يعدّها معاك.' : 'Pick one small thing to repeat daily and the app will keep the streak.'}
          action={settings.lang === 'ar' ? 'أضف أول عادة' : 'Add your first habit'}
          onAction={() => setOpen(true)} />
      )}
      {habits.length > 0 && <button className="btn primary block" onClick={() => setOpen(true)}>+ {t('addHabit')}</button>}

      <Sheet open={open} onClose={() => setOpen(false)} title={t('addHabit')}>
        <Field label={t('title')}><input value={name} onChange={e => setName(e.target.value)} autoFocus /></Field>
        <Field label={settings.lang === 'ar' ? 'الأيقونة' : 'Icon'}>
          <div className="chips">
            {['leaf', 'book', 'run', 'water', 'lotus', 'pen', 'moon', 'dumbbell'].map(i => (
              <button key={i} className={'chip' + (icon === i ? ' on' : '')} onClick={() => setIcon(i)} aria-label={i}><FwIcon name={i} size={16} /></button>
            ))}
          </div>
        </Field>
        <Field label={settings.lang === 'ar' ? 'مرات في الأسبوع' : 'Times per week'}>
          <div className="chips">
            {[1, 2, 3, 4, 5, 6, 7].map(n => (
              <button key={n} className={'chip' + (target === n ? ' on' : '')} onClick={() => setTarget(n)}>{n}</button>
            ))}
          </div>
        </Field>
        <button className="btn primary block" onClick={add}>{t('save')}</button>
      </Sheet>
    </div>
  )
}

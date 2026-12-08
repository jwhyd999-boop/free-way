import { useNav } from '../nav'
import { FwIcon } from '../icons'
import { useT } from '../ui'
import { useApp } from '../store'
import { analytics, today } from '../core'

export function More() {
  const t = useT()
  const { setScreen } = useNav()
  const { tasks, sessions, habits, habitLogs, goals } = useApp()
  const a = analytics(tasks, sessions, habits, habitLogs, 7)
  const items: { k: Parameters<typeof setScreen>[0]; icon: string; label: string; sub: string }[] = [
    { k: 'calendar', icon: 'calendar', label: t('calendar'), sub: t('agenda') },
    { k: 'habits', icon: 'habits', label: t('habits'), sub: `${habits.length} ${t('habits')}` },
    { k: 'goals', icon: 'goals', label: t('goals'), sub: `${goals.length}` },
    { k: 'focus', icon: 'focus', label: t('focus'), sub: `${a.focusTotal} ${t('minutes')}` },
    { k: 'analytics', icon: 'chart', label: t('analytics'), sub: `${a.doneTotal} ${t('doneCount')}` },
    { k: 'settings', icon: 'gear', label: t('settings'), sub: t('backup') }
  ]
  return (
    <div>
      <div className="hello" style={{ marginBottom: 14 }}>
        <h1>{t('more')}</h1>
        <p>{today()}</p>
      </div>
      <div className="card tight">
        {items.map(i => (
          <button key={i.k} className="settings-row" onClick={() => setScreen(i.k)}>
            <span className="ic"><FwIcon name={i.icon} size={18} /></span>
            <span className="lb"><b>{i.label}</b><span>{i.sub}</span></span>
            <span className="muted">›</span>
          </button>
        ))}
      </div>
    </div>
  )
}

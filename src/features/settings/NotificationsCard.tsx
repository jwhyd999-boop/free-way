import { Card } from '../../design/primitives'
import { useSettings } from '../../data/live'
import { saveSettings } from '../../data/repo'
import { native } from '../../native'

/** The switches that decide which reminders Android is allowed to fire. */
const SWITCHES = [
  { key: 'notifTasks', label: 'المهام' },
  { key: 'notifEvents', label: 'المواعيد' },
  { key: 'notifHabits', label: 'العادات' },
  { key: 'notifFocus', label: 'التركيز' }
] as const

export function NotificationsCard() {
  const settings = useSettings()
  if (!settings) return null

  const on = settings.notifications
  const supported = Boolean(native())

  return (
    <Card className="fw-card fw-set">
      <div className="fw-set__row">
        <span className="fw-set__k">التنبيهات</span>
        <span className="fw-set__v">{on ? 'شغالة' : 'مقفولة'}</span>
      </div>

      <button
        type="button"
        className="fw-set__act"
        aria-pressed={on}
        onClick={() => void saveSettings({ notifications: !on })}
      >
        {on ? 'اقفل كل التنبيهات' : 'شغّل التنبيهات'}
      </button>

      {on &&
        SWITCHES.map(s => (
          <button
            key={s.key}
            type="button"
            className="fw-set__row fw-set__toggle"
            aria-pressed={settings[s.key]}
            onClick={() => void saveSettings({ [s.key]: !settings[s.key] } as never)}
          >
            <span className="fw-set__k">{s.label}</span>
            <span className={`fw-switch${settings[s.key] ? ' on' : ''}`} aria-hidden="true">
              <i />
            </span>
          </button>
        ))}

      <p className="fw-set__hint">
        {supported
          ? 'التنبيهات بتتسجل في أندرويد، فبتوصل والتطبيق مقفول.'
          : 'المتصفح مش بيوصل تنبيهات النظام؛ دي بتشتغل جوه تطبيق الأندرويد اللي هيتثبت على الموبايل.'}
      </p>
    </Card>
  )
}

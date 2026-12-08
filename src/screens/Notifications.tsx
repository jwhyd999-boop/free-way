import { FwIcon } from '../icons'
import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { Toggle } from '../ui'
import { REMINDER_LEADS } from '../engine'
import { native } from '../native'

type Kind = 'notifTasks' | 'notifEvents' | 'notifFocus' | 'notifHabits'

export function Notifications() {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const { settings, saveSettings, notify } = useApp()
  const [perm, setPerm] = useState<string>(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported')

  useEffect(() => {
    if (typeof Notification !== 'undefined') setPerm(Notification.permission)
  }, [])

  const ask = async () => {
    if (typeof Notification === 'undefined') return notify(L('المتصفح ده مش بيدعم الإشعارات', 'This browser has no notification support'))
    const p = await Notification.requestPermission()
    setPerm(p)
    if (p === 'granted') notify(L('الإشعارات اتفعّلت', 'Notifications enabled'))
  }

  const test = async () => {
    // inside the Android app the real path is an alarm + system notification, not the web API
    const bridge = native()
    if (bridge?.scheduleReminder) {
      const at = Date.now() + 10000
      bridge.scheduleReminder('test-' + at, 'FREE WAY', L('إشعار تجريبي — الإشعارات شغالة', 'Test notification — all good'), at, 'home')
      notify(L('هيوصلك إشعار بعد ١٠ ثواني — اقفل التطبيق عشان تتأكد', 'A notification lands in 10 seconds — close the app to check'))
      return
    }
    if (typeof Notification === 'undefined') return
    if (Notification.permission !== 'granted') return ask()
    try {
      const reg = await navigator.serviceWorker?.getRegistration()
      if (reg) await reg.showNotification('FREE WAY', { body: L('إشعار تجريبي — كل حاجة شغالة', 'Test notification — all good'), tag: 'fw-test' })
      else new Notification('FREE WAY', { body: L('إشعار تجريبي — كل حاجة شغالة', 'Test notification — all good') })
      notify(L('بعتنالك إشعار', 'Test notification sent'))
    } catch {
      notify(L('معرفناش نبعت الإشعار', 'Could not send the notification'))
    }
  }

  const rows: { key: Kind; ar: string; en: string; subAr: string; subEn: string }[] = [
    { key: 'notifTasks', ar: 'تذكير المهام', en: 'Task reminders', subAr: 'قبل ميعاد المهمة', subEn: 'Before a task is due' },
    { key: 'notifEvents', ar: 'أحداث التقويم', en: 'Calendar events', subAr: 'قبل الموعد بـ ١٠ دقايق', subEn: '10 minutes before' },
    { key: 'notifFocus', ar: 'التركيز والاستراحة', en: 'Focus and breaks', subAr: 'لما الجلسة تخلص', subEn: 'When a session ends' },
    { key: 'notifHabits', ar: 'تذكير العادات', en: 'Habit reminders', subAr: 'مرة كل يوم', subEn: 'Once a day' }
  ]

  const s = settings as unknown as Record<string, boolean | undefined>

  return (
    <div>
      <div className="hello" style={{ marginBottom: 12 }}>
        <h1>{L('الإشعارات', 'Notifications')}</h1>
        <p>{L('توصلك حتى لو التطبيق مقفول', 'They reach you even with the app closed')}</p>
      </div>

      <div className="card tight">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
          <b style={{ fontSize: 14 }}>{L('التنبيه قبل ميعاد المهمة', 'Remind me before a task')}</b>
          <span className="muted">{L('بيتحسب من ميعاد المهمة', 'Counted back from the due time')}</span>
        </div>
        <div className="fw-filters">
          {REMINDER_LEADS.map(o => (
            <button key={o.id}
              className={'chip' + ((settings.reminderLead ?? 'm10') === o.id ? ' on' : '')}
              onClick={() => saveSettings({ reminderLead: o.id })}>
              {lang === 'ar' ? o.ar : o.en}
            </button>
          ))}
        </div>
      </div>

      <div className="card tight">
        <div className="settings-row">
          <span className="ic"><FwIcon name="bell" size={18} /></span>
          <span className="lb"><b>{L('الإشعارات', 'Notifications')}</b><span>{L('تشغيل أو إيقاف الكل', 'Turn everything on or off')}</span></span>
          <Toggle on={settings.notifications} onChange={v => saveSettings({ notifications: v })} />
        </div>
        {rows.map(r => (
          <div className="settings-row" key={r.key}>
            <span className="ic"><FwIcon name={r.key === 'notifTasks' ? 'checkCircle' : r.key === 'notifEvents' ? 'calendar' : r.key === 'notifFocus' ? 'focus' : 'refresh'} size={16} /></span>
            <span className="lb"><b>{lang === 'ar' ? r.ar : r.en}</b><span>{lang === 'ar' ? r.subAr : r.subEn}</span></span>
            <Toggle on={s[r.key] !== false} onChange={v => saveSettings({ [r.key]: v } as never)} />
          </div>
        ))}
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 6 }}>{L('الصلاحية', 'Permission')}</h3>
        <p className="muted" style={{ fontSize: 13, marginBottom: 10 }}>
          {perm === 'granted'
            ? L('الإشعارات مسموحة على الجهاز ده', 'Notifications are allowed on this device')
            : perm === 'denied'
              ? L('الإشعارات مرفوضة — فعّلها من إعدادات المتصفح', 'Notifications are blocked — allow them in browser settings')
              : L('لسه مسألناش. دوس تحت.', 'We have not asked yet. Tap below.')}
        </p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="auth-btn" style={{ marginTop: 0 }} onClick={ask}>{L('اسمح بالإشعارات', 'Allow notifications')}</button>
          <button className="btn" onClick={test}>{L('إشعار تجريبي', 'Test')}</button>
        </div>
      </div>

      <p className="muted" style={{ fontSize: 12 }}>
        {L('في نسخة الأندرويد الإشعارات بتوصل والتطبيق مقفول. في المتصفح لازم تسطّب التطبيق على الشاشة الرئيسية.', 'In the Android app notifications arrive with the app closed. In the browser the app has to be installed to the home screen.')}
      </p>
    </div>
  )
}

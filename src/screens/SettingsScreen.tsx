import { useRef, useState } from 'react'
import { hashPin, pinMatches, validPin } from '../lock'
import { useApp } from '../store'
import { FwIcon } from '../icons'
import { useT, Toggle, Modal, Sheet } from '../ui'
import { db, defaultSettings, type Lang } from '../core'
import { APP_VERSION } from '../legal'
import { useNav } from '../nav'
import { Diagnostics } from './Diagnostics'

const ACCENTS = ['#F2603C', '#7C6CF0', '#2E9E7B', '#2C6FA8', '#D9A03C', '#D2547B']

export function SettingsScreen() {
  const t = useT()
  const { settings, saveSettings, importData, resetAll, notify, tasks, pages, projects, habits, habitLogs, goals, sessions, events, views } = useApp()
  const setScreen = useNav(s => s.setScreen)
  const setOfferOpen = useNav(s => s.setOfferOpen)
  const fileRef = useRef<HTMLInputElement>(null)
  const [diag, setDiag] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [lockOpen, setLockOpen] = useState(false)
  const [cur, setCur] = useState('')
  const [pin1, setPin1] = useState('')
  const [pin2, setPin2] = useState('')
  const [err, setErr] = useState('')
  const ar = settings.lang === 'ar'

  const saveLock = async () => {
    setErr('')
    if (settings.pin && !(await pinMatches(cur, settings.pin))) { setErr(ar ? 'الرقم الحالي غلط' : 'That PIN is wrong'); return }
    if (!validPin(pin1)) { setErr(ar ? 'الرقم من ٤ لـ٦ أرقام' : 'Use 4 to 6 digits'); return }
    if (pin1 !== pin2) { setErr(ar ? 'الرقمين مش زي بعض' : 'The two PINs differ'); return }
    saveSettings({ pin: await hashPin(pin1) })
    setLockOpen(false); setCur(''); setPin1(''); setPin2('')
    notify(ar ? 'اتفعّل قفل التطبيق' : 'App lock is on')
  }
  const removeLock = async () => {
    setErr('')
    if (!(await pinMatches(cur, settings.pin))) { setErr(ar ? 'الرقم الحالي غلط' : 'That PIN is wrong'); return }
    saveSettings({ pin: undefined })
    setLockOpen(false); setCur(''); setPin1(''); setPin2('')
    notify(ar ? 'اتشال قفل التطبيق' : 'App lock is off')
  }

  const exportJson = async () => {
    const files = await db.attachments.toArray()
    const templates = await db.templates.toArray()
    const data = {
      version: 2, exportedAt: new Date().toISOString(), settings, tasks, projects, pages, habits, habitLogs, goals, sessions, events, views,
      // file rows travel as metadata only, the file itself stays in the bucket and comes back by path
      attachments: files.map(({ blob: _blob, ...a }) => a),
      templates
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `freeway-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click()
    URL.revokeObjectURL(url)
    notify(`اتنزل ملف النسخة الاحتياطية · ${files.length} مرفق`)
  }

  const onFile = async (f: File) => {
    try {
      const text = await f.text()
      const data = JSON.parse(text)
      if (!data || !Array.isArray(data.tasks)) throw new Error('bad')
      await importData(data)
    } catch {
      notify('الملف مش سليم')
    }
  }

  return (
    <div>
      <Diagnostics open={diag} onClose={() => setDiag(false)} />
      <Sheet open={lockOpen} onClose={() => { setLockOpen(false); setErr('') }} title={ar ? 'قفل التطبيق' : 'App lock'}>
        {settings.pin && (
          <label className="lockfield">
            <span>{ar ? 'الرقم الحالي' : 'Current PIN'}</span>
            <input type="password" inputMode="numeric" value={cur} onChange={e => setCur(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          </label>
        )}
        <label className="lockfield">
          <span>{ar ? 'رقم جديد (٤–٦ أرقام)' : 'New PIN (4–6 digits)'}</span>
          <input type="password" inputMode="numeric" value={pin1} onChange={e => setPin1(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        </label>
        <label className="lockfield">
          <span>{ar ? 'تأكيد الرقم' : 'Repeat the PIN'}</span>
          <input type="password" inputMode="numeric" value={pin2} onChange={e => setPin2(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        </label>
        {err && <p className="lockerr">{err}</p>}
        <button className="btn primary block" onClick={saveLock}>{ar ? 'احفظ الرقم' : 'Save the PIN'}</button>
        {settings.pin && <button className="btn block" style={{ marginTop: 8 }} onClick={removeLock}>{ar ? 'شيل القفل' : 'Remove the lock'}</button>}
      </Sheet>
      <div className="hello" style={{ marginBottom: 12 }}>
        <h1>{t('settings')}</h1>
        <p>{t('designedBy')}</p>
      </div>

      <div className="card tight">
        <div className="settings-row">
          <span className="ic"><FwIcon name="globe" size={18} /></span>
          <span className="lb"><b>{t('language')}</b><span>{settings.lang === 'ar' ? 'العربية (RTL)' : 'English (LTR)'}</span></span>
          <div className="seg" style={{ width: 130 }}>
            {(['ar', 'en'] as Lang[]).map(l => (
              <button key={l} className={settings.lang === l ? 'on' : ''} onClick={() => saveSettings({ lang: l })}>{l === 'ar' ? 'ع' : 'EN'}</button>
            ))}
          </div>
        </div>
        <button className="settings-row" onClick={() => setLockOpen(true)}>
          <span className="ic"><FwIcon name="checkSquare" size={18} /></span>
          <span className="lb"><b>{ar ? 'قفل التطبيق' : 'App lock'}</b><span>{settings.pin ? (ar ? 'مفعّل — بيسأل بعد دقيقة في الخلفية' : 'On — asks after a minute in the background') : (ar ? 'مقفول' : 'Off')}</span></span>
          <span className="pill">{settings.pin ? (ar ? 'تغيير' : 'Change') : (ar ? 'تفعيل' : 'Turn on')}</span>
        </button>
        <button className="settings-row" onClick={() => setScreen('themes')}>
          <span className="ic"><FwIcon name="palette" size={18} /></span>
          <span className="lb"><b>{t('theme')}</b><span>{t('themes')}</span></span>
          <span className="muted">›</span>
        </button>
        <button className="settings-row" onClick={() => setDiag(true)}>
          <span className="ic"><FwIcon name="pulse" size={18} /></span>
          <span className="lb">
            <b>{settings.lang === 'ar' ? 'تشخيص التطبيق' : 'App diagnostics'}</b>
            <span>{settings.lang === 'ar' ? 'جوجل · الصوت · المؤقت' : 'Google · voice · timer'}</span>
          </span>
          <span className="muted">›</span>
        </button>
        <button className="settings-row" onClick={() => setScreen('notifications')}>
          <span className="ic"><FwIcon name="bell" size={18} /></span>
          <span className="lb"><b>{t('notifications')}</b><span>{settings.notifications ? t('on') : t('off')}</span></span>
          <span className="muted">›</span>
        </button>
        <button className="settings-row" onClick={() => setOfferOpen(true)}>
          <span className="ic"><FwIcon name="gift" size={18} /></span>
          <span className="lb"><b>{t('offer')}</b><span>{t('offerSub')}</span></span>
          <span className="muted">›</span>
        </button>
        <button className="settings-row" onClick={() => setScreen('about')}>
          <span className="ic"><FwIcon name="sparkles" size={18} /></span>
          <span className="lb"><b>{t('about')}</b><span>{t('aboutSub')}</span></span>
          <span className="muted">›</span>
        </button>
        <button className="settings-row" onClick={() => setScreen('account')}>
          <span className="ic"><FwIcon name="user" size={18} /></span>
          <span className="lb"><b>{t('account')}</b><span>{t('profileAndPassword')}</span></span>
          <span className="muted">›</span>
        </button>
      </div>

      <div className="card tight">
        <div className="settings-row">
          <span className="ic"><FwIcon name="clock" size={18} /></span>
          <span className="lb"><b>{t('workHours')}</b><span>{settings.workStart} – {settings.workEnd}</span></span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input type="time" lang="en-GB" value={settings.workStart} onChange={e => saveSettings({ workStart: e.target.value })}
              style={{ width: 96, background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 10, padding: '6px 8px', fontSize: 12.5 }} />
            <input type="time" lang="en-GB" value={settings.workEnd} onChange={e => saveSettings({ workEnd: e.target.value })}
              style={{ width: 96, background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 10, padding: '6px 8px', fontSize: 12.5 }} />
          </div>
        </div>
        <div className="settings-row">
          <span className="ic"><FwIcon name="calendar" size={18} /></span>
          <span className="lb"><b>{t('weekStart')}</b><span>{settings.weekStart === 6 ? (settings.lang === 'ar' ? 'السبت' : 'Saturday') : (settings.lang === 'ar' ? 'الأحد' : 'Sunday')}</span></span>
          <div className="seg" style={{ width: 120 }}>
            <button className={settings.weekStart === 6 ? 'on' : ''} onClick={() => saveSettings({ weekStart: 6 })}>س</button>
            <button className={settings.weekStart === 0 ? 'on' : ''} onClick={() => saveSettings({ weekStart: 0 })}>ح</button>
          </div>
        </div>
        <div className="settings-row">
          <span className="ic"><FwIcon name="bell" size={18} /></span>
          <span className="lb"><b>{t('notifications')}</b><span>{settings.notifications ? 'on' : 'off'}</span></span>
          <Toggle on={settings.notifications} onChange={v => {
            saveSettings({ notifications: v })
            if (v && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => { })
          }} />
        </div>
        <div className="settings-row">
          <span className="ic"><FwIcon name="sparkles" size={18} /></span>
          <span className="lb"><b>{t('planProposal')}</b><span>{settings.autoPlan ? 'on' : 'off'}</span></span>
          <Toggle on={settings.autoPlan} onChange={v => saveSettings({ autoPlan: v })} />
        </div>
      </div>

      <div className="card">
        <div className="h-row"><h3>{t('weights')}</h3><button className="pill" onClick={() => saveSettings({ weights: defaultSettings.weights })}>{t('resetWeights')}</button></div>
        {(['urgency', 'importance', 'time', 'goal', 'context'] as const).map(k => (
          <div key={k} style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700 }}>
              <span>{t('w_' + k)}</span><span className="muted">{settings.weights[k]}%</span>
            </div>
            <input type="range" min={0} max={60} value={settings.weights[k]} style={{ width: '100%', accentColor: 'var(--accent)' }}
              onChange={e => saveSettings({ weights: { ...settings.weights, [k]: Number(e.target.value) } })} />
          </div>
        ))}
      </div>

      <div className="card tight">
        <button className="settings-row" onClick={exportJson}>
          <span className="ic"><FwIcon name="download" size={18} /></span><span className="lb"><b>{t('exportJson')}</b><span>JSON</span></span><span className="muted">›</span>
        </button>
        <button className="settings-row" onClick={() => fileRef.current?.click()}>
          <span className="ic"><FwIcon name="upload" size={18} /></span><span className="lb"><b>{t('importJson')}</b><span>JSON</span></span><span className="muted">›</span>
        </button>
        <input ref={fileRef} type="file" accept="application/json" style={{ display: 'none' }}
          onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f) }} />
        <button className="settings-row" onClick={() => setConfirmReset(true)}>
          <span className="ic"><FwIcon name="trash" size={18} /></span><span className="lb"><b style={{ color: '#D2543B' }}>{t('reset')}</b></span><span className="muted">›</span>
        </button>
      </div>

      <p className="muted" style={{ textAlign: 'center', fontSize: 12, margin: '18px 0' }}>
        FREE WAY v{APP_VERSION} · {t('designedBy')}
      </p>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)}>
        <h3 style={{ fontSize: 16, fontWeight: 900, marginBottom: 8 }}>{t('reset')}</h3>
        <p className="muted" style={{ marginBottom: 14 }}>{t('resetConfirm')}</p>
        <div style={{ display: 'flex', gap: 9 }}>
          <button className="btn danger" style={{ flex: 1 }} onClick={() => { resetAll(); setConfirmReset(false) }}>{t('delete')}</button>
          <button className="btn" onClick={() => setConfirmReset(false)}>{t('cancel')}</button>
        </div>
      </Modal>
    </div>
  )
}

import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../design/icons'
import { Btn, Card, Chip, IconBtn, ScreenHead, SectionHead } from '../../design/primitives'
import { useSettings } from '../../data/live'
import { db } from '../../core'
import { saveSettings } from '../../data/repo'
import { useAuth } from '../../auth'
import { hashPin, pinMatches, validPin } from '../../lock'
import { describeBackup, parseBackup } from '../../data/backup'
import { buildBackup, restoreBackup } from '../../data/backupRestore'
import { useToast } from '../../app/toast'
import { SAVE_MESSAGE, saveTextFile } from '../../data/saveFile'
import { SyncCard } from '../sync/SyncCard'
import { NotificationsCard } from './NotificationsCard'
import { OfferScreen } from '../offer/OfferScreen'
import { useUi } from '../../app/ui'
import './settings.css'

export default function SettingsScreen() {
  const settings = useSettings()
  const navigate = useNavigate()
  const push = useToast(s => s.push)
  const user = useAuth(s => s.user)
  const signOut = useAuth(s => s.signOut)
  const changePassword = useAuth(s => s.changePassword)
  const markUnlocked = useUi(s => s.markUnlocked)

  const file = useRef<HTMLInputElement>(null)
  const [pasted, setPasted] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState<{ ok: boolean; lines: string[] } | null>(null)
  const [pinOpen, setPinOpen] = useState(false)
  const [pin1, setPin1] = useState('')
  const [pin2, setPin2] = useState('')
  const [pinMsg, setPinMsg] = useState('')
  const [pwOpen, setPwOpen] = useState(false)
  const [offerOpen, setOfferOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [pwMsg, setPwMsg] = useState('')

  const exportNow = async () => {
    setBusy(true)
    try {
      const data = await buildBackup()
      const result = await saveTextFile(
        `freeway-backup-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json',
        JSON.stringify(data, null, 2)
      )
      push(SAVE_MESSAGE[result])
    } finally {
      setBusy(false)
    }
  }

  const importFile = async (f: File) => importText(await f.text().catch(() => ''))

  const importText = async (text: string) => {
    setBusy(true)
    setReport(null)
    try {
      const result = parseBackup(text)
      if (!result.ok) {
        setReport({ ok: false, lines: result.errors })
        return
      }
      const done = await restoreBackup(result.data!)
      setReport({
        ok: true,
        lines: [
          `اترجع ${done.restored} صف.`,
          describeBackup(result),
          result.ignored.length ? `اتجاهل جداول مش معروفة: ${result.ignored.join('، ')}` : '',
          done.skipped.length ? `جداول لسه مش بتترجع: ${done.skipped.join('، ')}` : ''
        ].filter(Boolean)
      })
    } catch {
      setReport({ ok: false, lines: ['الملف مقروءش.'] })
    } finally {
      setBusy(false)
    }
  }

  const savePin = async () => {
    setPinMsg('')
    if (!validPin(pin1)) return setPinMsg('الرقم من ٤ لـ٦ أرقام.')
    if (pin1 !== pin2) return setPinMsg('الرقمين مش زي بعض.')
    await saveSettings({ pin: await hashPin(pin1) })
    // read it back: a lock that only looked saved is worse than no lock at all
    const stored = await db.settings.get('app')
    if (!stored?.pin) return setPinMsg('الرقم ماحصلش، جرّب تاني.')
    // setting a PIN must not lock the person who just set it
    markUnlocked()
    setPin1('')
    setPin2('')
    setPinOpen(false)
    push('اتفعّل قفل التطبيق')
  }

  const clearPin = async () => {
    setPinMsg('')
    if (settings?.pin && !(await pinMatches(pin1, settings.pin))) return setPinMsg('الرقم الحالي غلط.')
    await saveSettings({ pin: undefined })
    setPin1('')
    setPinOpen(false)
    push('اتشال قفل التطبيق')
  }

  const savePassword = async () => {
    setPwMsg('')
    if (pw.length < 8) return setPwMsg('كلمة السر لازم ٨ حروف على الأقل.')
    const r = await changePassword('', pw)
    if (!r.ok) return setPwMsg('مقدرتش أغيّرها دلوقتي. جرّب تاني.')
    setPw('')
    setPwOpen(false)
    push('اتغيرت كلمة السر')
  }

  return (
    <div className="fw-settings">
      <ScreenHead
        kicker="FREE WAY"
        title="الإعدادات"
        trail={
          <IconBtn label="رجوع" onClick={() => navigate(-1)}>
            <Icon.back size={18} />
          </IconBtn>
        }
      />

      <SectionHead title="الحساب" />
      <Card className="fw-card fw-set">
        <div className="fw-set__row">
          <span className="fw-set__k">البريد</span>
          <span className="fw-set__v" dir="ltr">
            {user?.email ?? '—'}
          </span>
        </div>
        <div className="fw-set__row">
          <span className="fw-set__k">الاسم</span>
          <span className="fw-set__v">{user?.profile.name || '—'}</span>
        </div>

        {pwOpen ? (
          <div className="fw-set__form">
            <input
              className="fw-input"
              type="password"
              value={pw}
              onChange={e => setPw(e.target.value)}
              placeholder="كلمة سر جديدة"
              aria-label="كلمة سر جديدة"
              dir="ltr"
            />
            {pwMsg && <p className="fw-set__err">{pwMsg}</p>}
            <div className="fw-inline">
              <Btn kind="primary" onClick={() => void savePassword()}>
                احفظ
              </Btn>
              <Btn kind="plain" onClick={() => setPwOpen(false)}>
                إلغاء
              </Btn>
            </div>
          </div>
        ) : (
          <button type="button" className="fw-set__act" onClick={() => setPwOpen(true)}>
            تغيير كلمة السر
          </button>
        )}

        <button type="button" className="fw-set__act fw-set__act--danger" onClick={signOut}>
          خروج من الحساب
        </button>
      </Card>

      <SectionHead title="قفل التطبيق" />
      <Card className="fw-card fw-set">
        <div className="fw-set__row">
          <span className="fw-set__k">قفل بـPIN</span>
          <span className="fw-set__v">{settings?.pin ? 'شغال' : 'مقفول'}</span>
        </div>

        {pinOpen ? (
          <div className="fw-set__form">
            {settings?.pin && (
              <input
                className="fw-input"
                type="password"
                inputMode="numeric"
                value={pin1}
                onChange={e => setPin1(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="الرقم الحالي"
                aria-label="الرقم الحالي"
                dir="ltr"
              />
            )}
            {!settings?.pin && (
              <>
                <input
                  className="fw-input"
                  type="password"
                  inputMode="numeric"
                  value={pin1}
                  onChange={e => setPin1(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="رقم جديد (٤–٦)"
                  aria-label="رقم جديد"
                  dir="ltr"
                />
                <input
                  className="fw-input"
                  type="password"
                  inputMode="numeric"
                  value={pin2}
                  onChange={e => setPin2(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="تأكيد الرقم"
                  aria-label="تأكيد الرقم"
                  dir="ltr"
                />
              </>
            )}
            {pinMsg && <p className="fw-set__err">{pinMsg}</p>}
            <div className="fw-inline">
              {!settings?.pin && (
                <Btn kind="primary" onClick={() => void savePin()}>
                  فعّل القفل
                </Btn>
              )}
              {settings?.pin && (
                <Btn kind="primary" onClick={() => void clearPin()}>
                  شيل القفل
                </Btn>
              )}
              <Btn kind="plain" onClick={() => setPinOpen(false)}>
                إلغاء
              </Btn>
            </div>
          </div>
        ) : (
          <button type="button" className="fw-set__act" onClick={() => setPinOpen(true)}>
            {settings?.pin ? 'غيّر أو شيل الرقم' : 'فعّل قفل بـPIN'}
          </button>
        )}
      </Card>

      <SectionHead title="المظهر" />
      <Card className="fw-card fw-set">
        <div className="fw-set__row">
          <span className="fw-set__k">الثيم</span>
          <span className="fw-set__v">{settings?.themeChosen && settings.theme === 'light' ? 'فاتح' : 'غامق'}</span>
        </div>
        <div className="fw-chips">
          <Chip tone={!settings?.themeChosen || settings.theme !== 'light' ? 'gold' : 'plain'} onClick={() => void saveSettings({ theme: 'dark', themeChosen: true })}>
            غامق
          </Chip>
          <Chip tone={settings?.themeChosen && settings.theme === 'light' ? 'gold' : 'plain'} onClick={() => void saveSettings({ theme: 'light', themeChosen: true })}>
            فاتح
          </Chip>
        </div>
      </Card>

      <SectionHead title="العرض" />
      <Card className="fw-card fw-set">
        <div className="fw-set__row">
          <span className="fw-set__k">عرض الإطلاق</span>
          <span className="fw-set__v">{settings?.offerClaimed ? 'اتحصّل' : '١٠ أماكن'}</span>
        </div>
        <button type="button" className="fw-set__act" onClick={() => setOfferOpen(true)}>
          شوف فاضل كام مكان
        </button>
      </Card>

      <SectionHead title="الإشعارات" />
      <NotificationsCard />

      <SectionHead title="المزامنة" />
      <SyncCard />

      <OfferScreen open={offerOpen} onClose={() => setOfferOpen(false)} />

      <SectionHead title="النسخة الاحتياطية" />
      <Card className="fw-card fw-set">
        <p className="fw-set__hint">
          الملف بيتفحص بالكامل قبل ما يترجع: أي صف مش مطابق للشكل المتوقع بيترفض الملف كله، ومفيش حاجة بتتكتب في
          الداتا قبل الفحص.
        </p>
        <Btn kind="primary" className="fw-btn--block" onClick={() => void exportNow()} disabled={busy}>
          نزّل نسخة احتياطية
        </Btn>
        <button type="button" className="fw-set__act" onClick={() => file.current?.click()} disabled={busy}>
          رجّع من ملف
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          aria-label="ملف النسخة الاحتياطية"
          hidden
          onChange={e => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void importFile(f)
          }}
        />
        <button type="button" className="fw-set__act" onClick={() => setPasteOpen(o => !o)} disabled={busy}>
          رجّع من نص ملصوق
        </button>
        {pasteOpen && (
          <>
            <textarea
              className="fw-input fw-input--area"
              value={pasted}
              onChange={e => setPasted(e.target.value)}
              placeholder="الصق محتوى النسخة الاحتياطية هنا"
              aria-label="نص النسخة الاحتياطية"
              dir="ltr"
              rows={5}
            />
            <Btn
              kind="primary"
              className="fw-btn--block"
              disabled={busy || !pasted.trim()}
              onClick={() => void importText(pasted).then(() => setPasted(''))}
            >
              رجّع من النص
            </Btn>
          </>
        )}
        {report && (
          <div className={`fw-set__report${report.ok ? '' : ' is-bad'}`} role="status">
            {report.lines.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>
        )}
      </Card>

      <SectionHead title="عن التطبيق" />
      <Card className="fw-card fw-set">
        <div className="fw-set__row">
          <span className="fw-set__k">الإصدار</span>
          <span className="fw-set__v" dir="ltr">
            {__APP_VERSION__}
          </span>
        </div>
        <div className="fw-set__row">
          <span className="fw-set__k">تصميم</span>
          <span className="fw-set__v">Mina Monir</span>
        </div>
      </Card>
    </div>
  )
}

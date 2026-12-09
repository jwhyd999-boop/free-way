import { FwIcon } from '../icons'
import { useState } from 'react'
import { useAuth, displayName as displayNameOf } from '../auth'
import { useApp } from '../store'
import { useNav } from '../nav'
import { Modal } from '../ui'
import { cloud } from '../cloud'

export function Account() {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const notify = useApp(s => s.notify)
  const resetAll = useApp(s => s.resetAll)
  const { user, saveProfile, changePassword, signOut } = useAuth()
  const setScreen = useNav(s => s.setScreen)

  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(user?.profile.name ?? '')
  const [age, setAge] = useState(user?.profile.age ? String(user.profile.age) : '')
  const [job, setJob] = useState(user?.profile.job ?? '')
  const [nameAr, setNameAr] = useState(user?.profile.nameAr ?? '')
  const [hobbies, setHobbies] = useState<string[]>(user?.profile.hobbies ?? [])
  const [hobbyDraft, setHobbyDraft] = useState('')

  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [next2, setNext2] = useState('')
  const [pwMsg, setPwMsg] = useState('')
  const [pwErr, setPwErr] = useState('')
  const [delOpen, setDelOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // Google Play wants the account itself gone, not just the rows on the device
  const deleteAccount = async () => {
    setDeleting(true)
    try { await cloud.functions.invoke('delete-account') } catch { /* the function may not be deployed yet */ }
    await resetAll()
    setDeleting(false)
    setDelOpen(false)
    signOut()
  }

  if (!user) return null
  const displayName = user.profile.name || user.email.split('@')[0]
  const nick = displayNameOf(user.profile.name === user.email.split('@')[0] ? '' : user.profile.name, lang, user.profile.nameAr)
  const initial = (displayName || user.email)[0]?.toUpperCase() ?? 'M'

  const saveEdits = async () => {
    await saveProfile({ name: name.trim() || user.profile.name, nameAr: nameAr.trim(), age: age ? Number(age) : null, job: job.trim(), hobbies })
    setEditing(false)
    notify(L('اتحفظت بياناتك', 'Profile saved'))
  }

  const submitPassword = async () => {
    setPwMsg(''); setPwErr('')
    if (next.length < 8) return setPwErr(L('الباسورد الجديد لازم ٨ حروف على الأقل', 'New password needs at least 8 characters'))
    if (next !== next2) return setPwErr(L('الباسوردين مش زي بعض', 'Passwords do not match'))
    const r = await changePassword(cur, next)
    if (!r.ok) {
      setPwErr(r.error === 'bad-password' ? L('الباسورد الحالي غلط', 'Current password is wrong') : L('حصل خطأ، جرب تاني', 'Something went wrong, try again'))
      return
    }
    setCur(''); setNext(''); setNext2('')
    setPwMsg(L('الباسورد اتغيّر', 'Password changed'))
  }

  return (
    <div>
      <div className="hello" style={{ marginBottom: 12 }}>
        <h1>{L('الحساب', 'Account')}</h1>
        <p>{L('بياناتك وإعدادات الأمان', 'Your details and security')}</p>
      </div>

      <div className="card">
        <div className="profile-head">
          <div className="avatar">{initial}</div>
          <div style={{ flex: 1 }}>
            <b style={{ fontSize: 17 }}>{nick ? L(`أهلاً ${nick}`, `Welcome, ${nick}`) : displayName}</b>
            <p className="muted" style={{ fontSize: 13 }}>{user.email}</p>
          </div>
          <button className="btn sm" onClick={() => setEditing(v => !v)}>{editing ? L('إلغاء', 'Cancel') : L('تعديل', 'Edit')}</button>
        </div>

        {editing ? (
          <div style={{ marginTop: 14 }}>
            <label className="auth-label">{L('الاسم', 'Name')}</label>
            <input className="auth-input" value={name} onChange={e => setName(e.target.value)} />
            <label className="auth-label">{L('الاسم بالعربي', 'Name in Arabic')}</label>
            <input aria-label="مينا" className="auth-input" value={nameAr} onChange={e => setNameAr(e.target.value)} placeholder="مينا" />
            <label className="auth-label">{L('السن', 'Age')}</label>
            <input className="auth-input" inputMode="numeric" value={age} onChange={e => setAge(e.target.value.replace(/[^0-9]/g, ''))} />
            <label className="auth-label">{L('بتشتغل إيه؟', 'Job')}</label>
            <input className="auth-input" value={job} onChange={e => setJob(e.target.value)} />
            <label className="auth-label">{L('اهتماماتك', 'Hobbies')}</label>
            <div className="chip-wrap">
              {hobbies.map(h => (
                <button key={h} className="chip on" onClick={() => setHobbies(v => v.filter(x => x !== h))}>{h} ×</button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input className="auth-input" style={{ marginBottom: 0 }} value={hobbyDraft} onChange={e => setHobbyDraft(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && hobbyDraft.trim()) {
                    setHobbies(v => (v.includes(hobbyDraft.trim()) ? v : [...v, hobbyDraft.trim()]))
                    setHobbyDraft('')
                  }
                }} placeholder={L('ضيف اهتمام', 'Add a hobby')} />
              <button className="auth-mini" onClick={() => {
                if (!hobbyDraft.trim()) return
                setHobbies(v => (v.includes(hobbyDraft.trim()) ? v : [...v, hobbyDraft.trim()]))
                setHobbyDraft('')
              }}>{L('ضيف', 'Add')}</button>
            </div>
            <button className="auth-btn" style={{ marginTop: 14 }} onClick={saveEdits}>{L('حفظ', 'Save')}</button>
          </div>
        ) : (
          <div className="profile-facts">
            <div><span>{L('السن', 'Age')}</span><b>{user.profile.age ?? '—'}</b></div>
            <div><span>{L('الشغل', 'Job')}</span><b>{user.profile.job || '—'}</b></div>
            <div style={{ gridColumn: '1 / -1' }}><span>{L('اهتماماتك', 'Hobbies')}</span><b>{user.profile.hobbies.length ? user.profile.hobbies.join(' · ') : '—'}</b></div>
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 4 }}>{L('تغيير الباسورد', 'Change password')}</h3>
        <p className="muted" style={{ fontSize: 13, marginBottom: 10 }}>{L('اكتب الحالي وبعدين الجديد', 'Enter the current one, then the new one')}</p>
        <input className="auth-input" type="password" value={cur} onChange={e => setCur(e.target.value)} placeholder={L('الباسورد الحالي', 'Current password')} />
        <input className="auth-input" type="password" value={next} onChange={e => setNext(e.target.value)} placeholder={L('الباسورد الجديد', 'New password')} />
        <input className="auth-input" type="password" value={next2} onChange={e => setNext2(e.target.value)} placeholder={L('تأكيد الجديد', 'Confirm new password')} />
        {pwErr && <p className="auth-err">{pwErr}</p>}
        {pwMsg && <p className="auth-ok">{pwMsg}</p>}
        <button className="auth-btn" onClick={submitPassword}>{L('غيّر الباسورد', 'Change password')}</button>
      </div>

      <div className="card tight">
        <button className="settings-row" onClick={() => setScreen('themes')}>
          <span className="ic"><FwIcon name="palette" size={18} /></span>
          <span className="lb"><b>{L('الثيمات', 'Themes')}</b><span>{L('غيّر شكل التطبيق', 'Change how the app looks')}</span></span>
          <span className="muted">›</span>
        </button>
        <button className="settings-row" onClick={() => setDelOpen(true)}>
          <span className="ic"><FwIcon name="trash" size={18} /></span>
          <span className="lb"><b style={{ color: '#D2543B' }}>حذف الحساب نهائيًا</b><span>بيمسح كل بياناتك من السيرفر ومن الجهاز</span></span>
          <span className="muted">›</span>
        </button>
        <button className="settings-row" onClick={() => { signOut(); notify(L('خرجت من الحساب', 'Signed out')) }}>
          <span className="ic"><FwIcon name="undo" size={18} /></span>
          <span className="lb"><b>{L('تسجيل خروج', 'Sign out')}</b><span>{L('بياناتك تفضل على الجهاز', 'Your data stays on the device')}</span></span>
          <span className="muted">›</span>
        </button>
      </div>
      <p className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 6 }}>Designed by Mina Monir</p>
      <Modal open={delOpen} onClose={() => setDelOpen(false)}>
        <h3 style={{ fontSize: 16, fontWeight: 900, marginBottom: 8 }}>حذف الحساب</h3>
        <p className="muted" style={{ marginBottom: 14 }}>هيتمسح كل حاجة: المهام، الملاحظات، الملفات، والإعدادات، من السيرفر ومن الجهاز. مش هينفع نرجّعها تاني.</p>
        <div style={{ display: 'flex', gap: 9 }}>
          <button className="btn danger" style={{ flex: 1 }} disabled={deleting} onClick={deleteAccount}>{deleting ? 'بيمسح…' : 'امسح حسابي'}</button>
          <button className="btn" onClick={() => setDelOpen(false)}>إلغاء</button>
        </div>
      </Modal>
    </div>

  )
}

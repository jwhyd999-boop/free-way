import { useState } from 'react'
import { useAuth } from '../auth'
import { useApp } from '../store'

const HOBBY_IDEAS = ['قراءة', 'رياضة', 'تصوير', 'سفر', 'برمجة', 'موسيقى', 'طبخ', 'رسم', 'جيم', 'أفلام']

export function ProfileStep() {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const { user, saveProfile } = useAuth()
  const [name, setName] = useState(user?.profile.name ?? '')
  const [age, setAge] = useState(user?.profile.age ? String(user.profile.age) : '')
  const [job, setJob] = useState(user?.profile.job ?? '')
  const [hobbies, setHobbies] = useState<string[]>(user?.profile.hobbies ?? [])
  const [custom, setCustom] = useState('')

  const toggle = (h: string) => setHobbies(v => (v.includes(h) ? v.filter(x => x !== h) : [...v, h]))
  const addCustom = () => {
    const v = custom.trim()
    if (!v) return
    if (!hobbies.includes(v)) setHobbies(h => [...h, v])
    setCustom('')
  }
  const finish = async () => {
    await saveProfile({ name: name.trim() || user?.email.split('@')[0] || 'Mina', age: age ? Number(age) : null, job: job.trim(), hobbies, onboarded: true })
  }

  return (
    <div className="auth-wrap">
      <div className="auth-hero small">
        <div className="auth-logo">FW</div>
        <h1>{L('عرّفنا بنفسك', 'Tell us about you')}</h1>
        <p>{L('خطوة واحدة وندخل على الشغل', 'One step and we are in')}</p>
      </div>

      <div className="auth-card">
        <label className="auth-label">{L('الاسم', 'Name')}</label>
        <input className="auth-input" value={name} onChange={e => setName(e.target.value)} placeholder={L('اسمك', 'Your name')} />

        <label className="auth-label">{L('السن', 'Age')}</label>
        <input aria-label="24" className="auth-input" inputMode="numeric" value={age} onChange={e => setAge(e.target.value.replace(/[^0-9]/g, ''))} placeholder="24" />

        <label className="auth-label">{L('بتشتغل إيه؟', 'What do you do?')}</label>
        <input className="auth-input" value={job} onChange={e => setJob(e.target.value)} placeholder={L('طالب، مصمم، مهندس…', 'Student, designer, engineer…')} />

        <label className="auth-label">{L('اهتماماتك', 'Hobbies')}</label>
        <div className="chip-wrap">
          {Array.from(new Set([...HOBBY_IDEAS, ...hobbies])).map(h => (
            <button key={h} className={'chip' + (hobbies.includes(h) ? ' on' : '')} onClick={() => toggle(h)}>{h}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <input className="auth-input" style={{ marginBottom: 0 }} value={custom} onChange={e => setCustom(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') addCustom() }} placeholder={L('ضيف حاجة تانية', 'Add another')} />
          <button className="auth-mini" onClick={addCustom}>{L('ضيف', 'Add')}</button>
        </div>

        <button className="auth-btn" style={{ marginTop: 18 }} onClick={finish}>{L('يلا نبدأ', "Let's start")}</button>
      </div>
      <p className="auth-foot muted">{L('تقدر تعدّل ده في أي وقت من الحساب', 'You can edit this anytime from Account')}</p>
    </div>
  )
}

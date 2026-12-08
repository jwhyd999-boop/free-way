import { useState } from 'react'
import { useAuth, isGmail, passwordStrength, looksLikeEmail } from '../auth'
import { useApp } from '../store'

type Mode = 'in' | 'up' | 'reset'

export function AuthScreen() {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const { signIn, signUp, resetPassword } = useAuth()

  const [mode, setMode] = useState<Mode>('in')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const [reset, setReset] = useState<{ password: string; delivered: boolean; mailReason?: string } | null>(null)

  const errText = (code?: string) => {
    const map: Record<string, [string, string]> = {
      'gmail-only': ['الإيميل لازم يكون Gmail (@gmail.com)', 'Email must be a Gmail address (@gmail.com)'],
      'bad-email': ['اكتب إيميل صحيح', 'Enter a valid email'],
      'short-password': ['الباسورد لازم ٨ حروف على الأقل', 'Password needs at least 8 characters'],
      'email-taken': ['الإيميل ده متسجل قبل كده، سجّل دخول', 'That email is already registered, sign in instead'],
      'no-account': ['مفيش حساب بالإيميل ده', 'No account with that email'],
      'bad-password': ['الباسورد غلط', 'Wrong password'],
      mismatch: ['الباسوردين مش زي بعض', 'Passwords do not match']
    }
    const hit = code ? map[code] : undefined
    return hit ? hit[lang === 'ar' ? 0 : 1] : L('حصل خطأ، جرب تاني', 'Something went wrong, try again')
  }

  const submit = async () => {
    setErr(''); setBusy(true)
    try {
      if (mode === 'up') {
        if (!isGmail(email)) return setErr(errText('gmail-only'))
        if (pw.length < 8) return setErr(errText('short-password'))
        if (pw !== pw2) return setErr(errText('mismatch'))
        const r = await signUp(email, pw)
        if (!r.ok) setErr(errText(r.error))
      } else if (mode === 'in') {
        if (!looksLikeEmail(email)) return setErr(errText('bad-email'))
        const r = await signIn(email, pw)
        if (!r.ok) setErr(errText(r.error))
      } else {
        if (!looksLikeEmail(email)) return setErr(errText('bad-email'))
        const r = await resetPassword(email)
        if (!r.ok || !r.password) setErr(errText(r.error))
        else setReset({ password: r.password, delivered: !!r.delivered, mailReason: r.mailReason })
      }
    } finally { setBusy(false) }
  }

  const copy = async () => {
    if (!reset) return
    try { await navigator.clipboard.writeText(reset.password); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { /* ignore */ }
  }

  const strength = passwordStrength(pw)

  return (
    <div className="auth-wrap">
      <div className="auth-hero">
        <div className="auth-logo">FW</div>
        <h1>FREE WAY</h1>
        <p>{L('وقتك في إيدك', 'Your time, in your hands')}</p>
      </div>

      <div className="auth-card">
        {reset ? (
          <>
            <h2>{L('باسورد جديد جاهز', 'New password ready')}</h2>
            <p className="auth-sub">
              {reset.delivered
                ? L(`بعتناه على ${email.trim().toLowerCase()}`, `Sent to ${email.trim().toLowerCase()}`)
                : L('لسه مفيش مرسل إيميل متوصل، فانسخه من هنا', 'No mail sender connected yet, so copy it from here')}
            </p>
            <div className="auth-passbox">
              <code>{reset.password}</code>
              <button className="auth-mini" onClick={copy}>{copied ? L('اتنسخ', 'Copied') : L('انسخ', 'Copy')}</button>
            </div>
            <p className="auth-note">
              {L('سجّل دخول بالباسورد ده، وبعدين غيّره من الحساب.', 'Sign in with this password, then change it from Account.')}
            </p>
            <button className="auth-btn" onClick={() => { setReset(null); setMode('in'); setPw('') }}>
              {L('سجّل دخول', 'Sign in')}
            </button>
          </>
        ) : (
          <>
            <div className="auth-tabs">
              <button className={mode === 'in' ? 'on' : ''} onClick={() => { setMode('in'); setErr('') }}>{L('دخول', 'Sign in')}</button>
              <button className={mode === 'up' ? 'on' : ''} onClick={() => { setMode('up'); setErr('') }}>{L('حساب جديد', 'Sign up')}</button>
            </div>

            <label className="auth-label">{L('الإيميل', 'Email')}</label>
            <input className="auth-input" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off"
              placeholder="name@gmail.com" value={email} onChange={e => setEmail(e.target.value)} />
            {mode === 'up' && email.length > 3 && !isGmail(email) && (
              <p className="auth-warn">{L('لازم إيميل Gmail ينتهي بـ @gmail.com', 'Must be a Gmail address ending in @gmail.com')}</p>
            )}

            {mode !== 'reset' && (
              <>
                <label className="auth-label">{L('الباسورد', 'Password')}</label>
                <input className="auth-input" type="password" value={pw} onChange={e => setPw(e.target.value)}
                  placeholder={mode === 'up' ? L('٨ حروف على الأقل', 'At least 8 characters') : '••••••••'} />
                {mode === 'up' && (
                  <div className="auth-strength">
                    {[0, 1, 2, 3].map(i => <i key={i} className={i < strength ? 'on' : ''} />)}
                    <span>{[L('ضعيف', 'Weak'), L('متوسط', 'Fair'), L('كويس', 'Good'), L('قوي', 'Strong')][Math.max(0, strength - 1)]}</span>
                  </div>
                )}
              </>
            )}

            {mode === 'up' && (
              <>
                <label className="auth-label">{L('تأكيد الباسورد', 'Confirm password')}</label>
                <input className="auth-input" type="password" value={pw2} onChange={e => setPw2(e.target.value)} placeholder="••••••••" />
              </>
            )}

            {err && <p className="auth-err">{err}</p>}

            <button className="auth-btn" disabled={busy} onClick={submit}>
              {busy ? L('لحظة…', 'One moment…')
                : mode === 'in' ? L('دخول', 'Sign in')
                  : mode === 'up' ? L('اعمل الحساب', 'Create account')
                    : L('ابعت باسورد جديد', 'Send me a new password')}
            </button>

            {mode === 'in' && (
              <button className="auth-link" onClick={() => { setMode('reset'); setErr('') }}>
                {L('نسيت الباسورد؟', 'Forgot password?')}
              </button>
            )}
            {mode === 'reset' && (
              <button className="auth-link" onClick={() => { setMode('in'); setErr('') }}>
                {L('رجوع للدخول', 'Back to sign in')}
              </button>
            )}
            {mode === 'up' && (
              <p className="auth-note">{L('بعد الحساب خطوة واحدة صغيرة: بياناتك الشخصية.', 'Right after signing up there is one short step: your profile.')}</p>
            )}
          </>
        )}
      </div>

      <p className="auth-foot">{L('يعمل أوفلاين · بياناتك على جهازك', 'Works offline · your data stays on your device')}</p>
      <p className="auth-foot muted">Designed by Mina Monir</p>
    </div>
  )
}

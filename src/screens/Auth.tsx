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
    <div className="authv2">
      <div className="authv2-glow a" aria-hidden="true" />
      <div className="authv2-glow b" aria-hidden="true" />

      <header className="authv2-head">
        <span className="authv2-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32">
            <path d="M7 25c0-8.5 4.5-13 12-13h3.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M18 6.5 24 12l-6 5.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <h1>{L('وقتك في إيدك', 'Your time, in your hands')}</h1>
        <p>{L('FREE WAY — مكان واحد للمهام والوقت والملاحظات', 'FREE WAY — one place for tasks, time and notes')}</p>
      </header>

      <section className="authv2-card">
        {reset ? (
          <div className="authv2-reset">
            <h2>{L('باسورد جديد جاهز', 'New password ready')}</h2>
            <p className="authv2-sub">
              {reset.delivered
                ? L(`بعتناه على ${email.trim().toLowerCase()}`, `Sent to ${email.trim().toLowerCase()}`)
                : L('لسه مفيش مرسل إيميل متوصل، فانسخه من هنا', 'No mail sender connected yet, so copy it from here')}
            </p>
            <div className="authv2-pass">
              <code>{reset.password}</code>
              <button className="authv2-mini" onClick={copy}>{copied ? L('اتنسخ', 'Copied') : L('انسخ', 'Copy')}</button>
            </div>
            <p className="authv2-note">
              {L('سجّل دخول بالباسورد ده، وبعدين غيّره من الحساب.', 'Sign in with this password, then change it from Account.')}
            </p>
            <button className="authv2-cta" onClick={() => { setReset(null); setMode('in'); setPw('') }}>
              {L('سجّل دخول', 'Sign in')}
            </button>
          </div>
        ) : (
          <>
            <div className="authv2-switch">
              <button className={mode === 'in' ? 'on' : ''} onClick={() => { setMode('in'); setErr('') }}>{L('دخول', 'Sign in')}</button>
              <button className={mode === 'up' ? 'on' : ''} onClick={() => { setMode('up'); setErr('') }}>{L('حساب جديد', 'Sign up')}</button>
            </div>

            <div className="authv2-fields">
              <label className="authv2-field">
                <span>{L('الإيميل', 'Email')}</span>
                <input type="email" inputMode="email" autoCapitalize="none" autoCorrect="off"
                  placeholder="name@gmail.com" value={email} onChange={e => setEmail(e.target.value)} />
              </label>
              {mode === 'up' && email.length > 3 && !isGmail(email) && (
                <p className="authv2-warn">{L('لازم إيميل Gmail ينتهي بـ @gmail.com', 'Must be a Gmail address ending in @gmail.com')}</p>
              )}

              {mode !== 'reset' && (
                <label className="authv2-field">
                  <span>{L('الباسورد', 'Password')}</span>
                  <input type="password" value={pw} onChange={e => setPw(e.target.value)}
                    placeholder={mode === 'up' ? L('٨ حروف على الأقل', 'At least 8 characters') : '••••••••'} />
                </label>
              )}
              {mode === 'up' && (
                <div className="authv2-strength">
                  {[0, 1, 2, 3].map(i => <i key={i} className={i < strength ? 'on' : ''} />)}
                  <span>{[L('ضعيف', 'Weak'), L('متوسط', 'Fair'), L('كويس', 'Good'), L('قوي', 'Strong')][Math.max(0, strength - 1)]}</span>
                </div>
              )}

              {mode === 'up' && (
                <label className="authv2-field">
                  <span>{L('تأكيد الباسورد', 'Confirm password')}</span>
                  <input type="password" value={pw2} onChange={e => setPw2(e.target.value)} placeholder="••••••••" />
                </label>
              )}
            </div>

            {err && <p className="authv2-err">{err}</p>}

            <button className="authv2-cta" disabled={busy} onClick={submit}>
              {busy ? L('لحظة…', 'One moment…')
                : mode === 'in' ? L('دخول', 'Sign in')
                  : mode === 'up' ? L('اعمل الحساب', 'Create account')
                    : L('ابعت باسورد جديد', 'Send me a new password')}
            </button>

            {mode === 'in' && (
              <button className="authv2-link" onClick={() => { setMode('reset'); setErr('') }}>
                {L('نسيت الباسورد؟', 'Forgot password?')}
              </button>
            )}
            {mode === 'reset' && (
              <button className="authv2-link" onClick={() => { setMode('in'); setErr('') }}>
                {L('رجوع للدخول', 'Back to sign in')}
              </button>
            )}
            {mode === 'up' && (
              <p className="authv2-note">{L('بعد الحساب خطوة واحدة صغيرة: بياناتك الشخصية.', 'Right after signing up there is one short step: your profile.')}</p>
            )}
          </>
        )}
      </section>

      <footer className="authv2-foot">
        <span>{L('يعمل أوفلاين · بياناتك على جهازك', 'Works offline · your data stays on your device')}</span>
        <span>Designed by Mina Monir</span>
      </footer>
    </div>
  )
}

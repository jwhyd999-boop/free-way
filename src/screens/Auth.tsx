import { useEffect, useState } from 'react'
import { useAuth, isGmail, passwordStrength, looksLikeEmail, GOOGLE_CLIENT_ID } from '../auth'
import { checkInvite, isValidCode } from '../cloud'
import { setGoogleError } from '../googleDebug'
import { useApp } from '../store'

type Mode = 'in' | 'up'

const Mark = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true">
    <path d="M7 25c0-8.5 4.5-13 12-13h3.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M18 6.5 24 12l-6 5.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const GoogleG = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.4 5.4 2.5 13.2l7.8 6.1C12.2 13.3 17.6 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-2.8-.4-4.1H24v8.4h12.5c-.3 2.1-1.6 5.2-4.7 7.3l7.6 5.9c4.5-4.2 6.7-10.3 6.7-17.5z" />
    <path fill="#FBBC05" d="M10.3 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.5 10.8l7.8-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2 1.4-4.7 2.4-8.3 2.4-6.4 0-11.8-3.8-13.7-9.9l-7.8 6.1C6.4 42.6 14.6 48 24 48z" />
  </svg>
)

export function AuthScreen() {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const { signIn, signUp, resetPassword, signInWithGoogle } = useAuth()

  const [mode, setMode] = useState<Mode>('in')
  const [showEmail, setShowEmail] = useState(false)
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const [forgot, setForgot] = useState(false)
  const [copied, setCopied] = useState(false)
  const [reset, setReset] = useState<{ password: string; delivered: boolean } | null>(null)
  const [codeNote, setCodeNote] = useState<{ ok: boolean; text: string } | null>(null)

  // the server owns the answer; this only says it out loud before the person commits
  useEffect(() => {
    if (mode !== 'up' || !isValidCode(code)) { setCodeNote(null); return }
    let alive = true
    const t = setTimeout(async () => {
      const r = await checkInvite(code)
      if (!alive) return
      if (r.status === 'offline') setCodeNote(null)
      else if (r.valid) setCodeNote({ ok: true, text: L('الكود متاح', 'Code is available') })
      else setCodeNote({ ok: false, text: /used/i.test(r.status) ? L('الكود ده اتستخدم خلاص', 'That code has already been used') : L('الكود مش صح', 'That code is not valid') })
    }, 450)
    return () => { alive = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, mode, lang])

  const errText = (code?: string) => {
    const map: Record<string, [string, string]> = {
      'gmail-only': ['الإيميل لازم يكون Gmail (@gmail.com)', 'Email must be a Gmail address (@gmail.com)'],
      'bad-email': ['اكتب إيميل صحيح', 'Enter a valid email'],
      'short-password': ['الباسورد لازم ٨ حروف على الأقل', 'Password needs at least 8 characters'],
      'email-taken': ['الإيميل ده متسجل قبل كده، سجّل دخول', 'That email is already registered, sign in instead'],
      'no-account': ['مفيش حساب بالإيميل ده', 'No account with that email'],
      'invite-used': ['الكود ده اتستخدم خلاص', 'That invite code has already been used'],
      'invite-required': ['محتاج كود دعوة', 'You need an invite code'],
      'invite-bad': ['الكود مش صح، راجع الكود اللي معاك', 'That invite code is not valid'],
      offline: ['مفيش اتصال بالسيرفر', 'No connection to the server'],
      'signup-failed': ['السيرفر مش قادر يكمّل التسجيل دلوقتي، جرب تاني', 'The server could not finish the signup, try again'],
      'bad-password': ['الباسورد غلط', 'Wrong password'],
      mismatch: ['الباسوردين مش زي بعض', 'Passwords do not match']
    }
    const hit = code ? map[code] : undefined
    return hit ? hit[lang === 'ar' ? 0 : 1] : L('حصل خطأ، جرب تاني', 'Something went wrong, try again')
  }

  const submit = async () => {
    setErr(''); setCodeNote(null); setBusy(true)
    try {
      if (forgot) {
        if (!looksLikeEmail(email)) return setErr(errText('bad-email'))
        const r = await resetPassword(email)
        if (!r.ok || !r.password) setErr(errText(r.error))
        else setReset({ password: r.password, delivered: !!r.delivered })
        return
      }
      if (mode === 'up') {
        if (!isGmail(email)) return setErr(errText('gmail-only'))
        if (pw.length < 8) return setErr(errText('short-password'))
        if (pw !== pw2) return setErr(errText('mismatch'))
        if (!code.trim()) return setErr(L('محتاج كود دعوة', 'You need an invite code'))
        const r = await signUp(email, pw, code)
        if (!r.ok) setErr(errText(r.error))
      } else {
        if (!looksLikeEmail(email)) return setErr(errText('bad-email'))
        const r = await signIn(email, pw)
        if (!r.ok) setErr(errText(r.error))
      }
    } finally { setBusy(false) }
  }

  const copy = async () => {
    if (!reset) return
    try { await navigator.clipboard.writeText(reset.password); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { /* ignore */ }
  }

  const google = async () => {
    const bridge = (window as any).FreeWayNative
    const inApp = !!(bridge || /;\s*wv\)/.test(navigator.userAgent))
    setGoogleError('step: button pressed')
    if (inApp && !bridge?.signInWithGoogle) {
      setGoogleError('bridge missing: FreeWayNative.signInWithGoogle is undefined')
      setNote(L('الجسر مش موجود في النسخة دي — استخدم الإيميل دلوقتي وهنصلّحه.', 'The native bridge is missing in this build — use email for now.'))
      return
    }
    if (!GOOGLE_CLIENT_ID) {
      setNote(L('الدخول بجوجل بيتفعّل بعد ربط عميل Google — استخدم الإيميل دلوقتي.', 'Google sign-in switches on once the Google client is connected — use email for now.'))
      return
    }
    setNote(L('بنجهّز الدخول بجوجل…', 'Opening Google…'))
    const r = await signInWithGoogle()
    if (!r.ok) {
      const code = r.error || ''
      const known = code && code !== 'access_denied' ? errText(code) : undefined
      const base = known || L('الدخول بجوجل مكملش، جرب تاني', 'Google sign-in did not finish, try again')
      // the raw code stays visible so a device failure can be diagnosed, not guessed
      setGoogleError('step: failed ' + code)
      setNote(code && !known ? base + ' · ' + code.slice(0, 90) : base)
    }
    else setNote('')
  }

  const strength = passwordStrength(pw)
  const switchMode = (m: Mode) => { setMode(m); setErr(''); setNote(''); setForgot(false); setReset(null) }

  return (
    <div className={'authw' + (showEmail ? ' compact' : '')}>
      <div className="authw-top">
        <span className="authw-logo"><Mark /></span>
        <span className="authw-word">FREE WAY</span>
      </div>

      <div className="authw-hero">
        <span className="authw-icon"><Mark /></span>
        <h1>{L('يومك كله في شاشة واحدة', 'Your whole day on one screen')}</h1>
        <p>{L('مهامك ومواعيدك وملاحظاتك وتركيزك في مكان واحد — بيفتح أوفلاين، وبياناتك معاك.', 'Tasks, calendar, notes and focus in one place — it opens offline and your data stays with you.')}</p>
        <div className="authw-chips">
          <span>{L('أوفلاين', 'Offline')}</span>
          <span>{L('بدون إعلانات', 'No ads')}</span>
          <span>{L('مزامنة اختيارية', 'Optional sync')}</span>
        </div>
      </div>

      <div className="authw-sheet">
        {!showEmail && (
          <div className="authw-toggle">
            <button className={mode === 'in' ? 'on' : ''} onClick={() => switchMode('in')}>{L('دخول', 'Sign in')}</button>
            <button className={mode === 'up' ? 'on' : ''} onClick={() => switchMode('up')}>{L('حساب جديد', 'Create account')}</button>
          </div>
        )}

        <button className="authw-google" onClick={google}>
          <span className="authw-g"><GoogleG /></span>
          {mode === 'up' ? L('اعمل حساب بجوجل', 'Continue with Google') : L('الدخول بجوجل', 'Continue with Google')}
        </button>

        {!showEmail ? (
          <button className="authw-mail" onClick={() => { setShowEmail(true); setErr('') }}>
            {L('الدخول بالإيميل', 'Use email instead')}
          </button>
        ) : (
          <div className="authw-form">
            <label className="authw-field">
              <span>{L('الإيميل', 'Email')}</span>
              <input type="email" inputMode="email" autoCapitalize="none" autoCorrect="off"
                placeholder="name@gmail.com" value={email} onChange={e => setEmail(e.target.value)} />
            </label>
            {mode === 'up' && email.length > 3 && !isGmail(email) && (
              <p className="authw-warn">{L('لازم إيميل Gmail ينتهي بـ @gmail.com', 'Must be a Gmail address ending in @gmail.com')}</p>
            )}

            {!forgot && (
              <label className="authw-field">
                <span>{L('الباسورد', 'Password')}</span>
                <input type="password" value={pw} onChange={e => setPw(e.target.value)}
                  placeholder={mode === 'up' ? L('٨ حروف على الأقل', 'At least 8 characters') : '••••••••'} />
              </label>
            )}
            {mode === 'up' && !forgot && (
              <div className="authw-strength">
                {[0, 1, 2, 3].map(i => <i key={i} className={i < strength ? 'on' : ''} />)}
                <span>{[L('ضعيف', 'Weak'), L('متوسط', 'Fair'), L('كويس', 'Good'), L('قوي', 'Strong')][Math.max(0, strength - 1)]}</span>
              </div>
            )}
            {mode === 'up' && !forgot && (
              <label className="authw-field">
                <span>{L('تأكيد الباسورد', 'Confirm password')}</span>
                <input type="password" value={pw2} onChange={e => setPw2(e.target.value)} placeholder="••••••••" />
              </label>
            )}
            {mode === 'up' && !forgot && (
              <label className="authw-field">
                <span>{L('كود الدعوة', 'Invite code')}</span>
                <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="FW-XXXX-XXXX" autoCapitalize="characters" />
              </label>
            )}
            {mode === 'up' && !forgot && codeNote && (
              <p className={codeNote.ok ? 'authw-warn' : 'authw-err'}>{codeNote.text}</p>
            )}

            {reset ? (
              <div className="authw-reset">
                <p className="authw-hint">
                  {reset.delivered
                    ? L(`بعتناه على ${email.trim().toLowerCase()}`, `Sent to ${email.trim().toLowerCase()}`)
                    : L('لسه مفيش مرسل إيميل متوصل، فانسخه من هنا', 'No mail sender connected yet, so copy it from here')}
                </p>
                <div className="authw-pass">
                  <code>{reset.password}</code>
                  <button onClick={copy}>{copied ? L('اتنسخ', 'Copied') : L('انسخ', 'Copy')}</button>
                </div>
              </div>
            ) : (
              <button className="authw-submit" disabled={busy} onClick={submit}>
                {busy ? L('لحظة…', 'One moment…')
                  : forgot ? L('ابعت باسورد جديد', 'Send a new password')
                    : mode === 'up' ? L('اعمل الحساب', 'Create the account')
                      : L('دخول', 'Sign in')}
              </button>
            )}

            {err && <p className="authw-err">{err}</p>}

            <div className="authw-links">
              {mode === 'in' && !forgot && <button onClick={() => { setForgot(true); setErr('') }}>{L('نسيت الباسورد؟', 'Forgot password?')}</button>}
              {forgot && <button onClick={() => { setForgot(false); setReset(null); setErr('') }}>{L('رجوع للدخول', 'Back to sign in')}</button>}
              {!forgot && (
                <button onClick={() => switchMode(mode === 'in' ? 'up' : 'in')}>
                  {mode === 'in' ? L('معنديش حساب', 'No account yet') : L('عندي حساب', 'I have an account')}
                </button>
              )}
              <button onClick={() => { setShowEmail(false); setErr(''); setNote(''); setForgot(false) }}>
                {L('استخدم جوجل', 'Use Google')}
              </button>
            </div>
          </div>
        )}

        {note && <p className="authw-hint">{note}</p>}
      </div>
    </div>
  )
}

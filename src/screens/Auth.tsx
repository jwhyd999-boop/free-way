import { useEffect, useState } from 'react'
import { useAuth, isGmail, passwordStrength, looksLikeEmail } from '../auth'
import { checkInvite, isValidCode, resendConfirmation } from '../cloud'
import { WHATSAPP_DISPLAY, WHATSAPP_URL } from '../invite'
import { useSpots } from '../entitlement'
import { useApp } from '../store'

type Mode = 'in' | 'up'

const Mark = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true">
    <path d="M7 25c0-8.5 4.5-13 12-13h3.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M18 6.5 24 12l-6 5.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export function AuthScreen() {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const { signIn, signUp, resetPassword } = useAuth()
  const spots = useSpots()
  const closed = spots.live && spots.left <= 0

  const [mode, setMode] = useState<Mode>('in')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [forgot, setForgot] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [confirmNote, setConfirmNote] = useState('')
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
      mismatch: ['الباسوردين مش زي بعض', 'Passwords do not match'],
      'mail-failed': ['مش قادرين نبعت الإيميل دلوقتي — جرب تاني بعد شوية', 'We could not send the email right now — try again shortly'],
      'mail-limit': ['بعتنالك إيميلات كتير في وقت قصير، استنى شوية وجرب تاني', 'Too many reset emails in a short time, wait a bit and try again'],
      'invalid-credentials': ['الإيميل أو الباسورد مش مظبوطين. لو لسه عامل حساب، أكّد إيميلك الأول وبعدين سجّل دخول', 'Email or password is wrong. If you just signed up, confirm your email first, then sign in'],
      'email-not-confirmed': ['لازم تأكد إيميلك الأول من الرسالة اللي بعتناها، وبعدها سجّل دخول', 'Confirm your email from the message we sent, then sign in'],
      'invite-check-unavailable': ['مش قادرين نتحقق من الكود دلوقتي، جرّب بعد شوية أو كلّم مينا على واتساب', 'Could not verify the code right now; try shortly or message Mina on WhatsApp']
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
        if (!r.ok) setErr(errText(r.error))
        else setResetSent(true)
        return
      }
      if (mode === 'up') {
        if (!isGmail(email)) return setErr(errText('gmail-only'))
        if (pw.length < 8) return setErr(errText('short-password'))
        if (pw !== pw2) return setErr(errText('mismatch'))
        if (!code.trim()) return setErr(L('محتاج كود دعوة', 'You need an invite code'))
        const r = await signUp(email, pw, code)
        if (!r.ok) setErr(errText(r.error))
        else if (r.needsConfirm) {
          setMode('in')
          setConfirmNote(L('اتعمل الحساب وكودك اتفعّل. أكّد إيميلك من الرسالة اللي وصلتك، وبعدها سجّل دخول هنا.',
            'Account created and your code is active. Confirm your email, then sign in here.'))
        }
      } else {
        if (!looksLikeEmail(email)) return setErr(errText('bad-email'))
        const r = await signIn(email, pw)
        if (!r.ok) setErr(errText(r.error))
      }
    } finally { setBusy(false) }
  }

  const strength = passwordStrength(pw)
  const switchMode = (m: Mode) => { setMode(m); setErr(''); setForgot(false); setResetSent(false) }

  return (
    <div className="authw compact">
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
        <div className="authw-toggle">
          <button className={mode === 'in' ? 'on' : ''} onClick={() => switchMode('in')}>{L('دخول', 'Sign in')}</button>
          <button className={mode === 'up' ? 'on' : ''} onClick={() => switchMode('up')}>{L('حساب جديد', 'Create account')}</button>
        </div>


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
                <input aria-label="••••••••" type="password" value={pw2} onChange={e => setPw2(e.target.value)} placeholder="••••••••" />
              </label>
            )}
            {mode === 'up' && !forgot && !closed && (
              <label className="authw-field">
                <span>{L('كود الدعوة', 'Invite code')}</span>
                <input aria-label="FW-XXXX-XXXX" value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="FW-XXXX-XXXX" autoCapitalize="characters" />
              </label>
            )}
            {mode === 'up' && !forgot && closed && (
              <div className="authw-closed">
                <b>{L('التسجيل مقفول', 'Registration is closed')}</b>
                <p>{L('الأماكن العشرة الأولى اتاخدت. للاشتراك تواصل مع المسؤول:', 'The first ten places are taken. To subscribe, contact the admin:')}</p>
                <a href="https://wa.me/201282676848?text=%D9%85%D8%B3%D8%A7%D8%A1%20%D8%A7%D9%84%D8%AE%D9%8A%D8%B1%20%D8%B9%D8%A7%D9%8A%D8%B2%20%D8%A7%D8%B4%D8%AA%D8%B1%D9%83%20%D9%81%D9%8A%20FREE%20WAY" target="_blank" rel="noreferrer">01282676848</a>
              </div>
            )}
            {mode === 'up' && !forgot && codeNote && (
              <p className={codeNote.ok ? 'authw-warn' : 'authw-err'}>{codeNote.text}</p>
            )}

            {resetSent ? (
              <div className="authw-reset">
                <p className="authw-hint">
                  {L(`بعتنالك لينك على ${email.trim().toLowerCase()} — افتحه واختار كلمة سر جديدة.`,
                     `We sent a link to ${email.trim().toLowerCase()} — open it and choose a new password.`)}
                </p>
                <p className="authw-hint">
                  {L('مش لاقيه؟ بص في الـSpam، واللينك شغال ساعة واحدة.', 'Not there? Check spam; the link works for one hour.')}
                </p>
              </div>
            ) : (
              <button className="authw-submit" disabled={busy || (mode === 'up' && closed && !forgot)} onClick={submit}>
                {busy ? L('لحظة…', 'One moment…')
                  : forgot ? L('ابعت باسورد جديد', 'Send a new password')
                    : mode === 'up' ? L('اعمل الحساب', 'Create the account')
                      : L('ادخل', 'Sign in')}
              </button>
            )}

            {confirmNote && (
              <div className="authw-reset">
                <p className="authw-hint">{confirmNote}</p>
                <button type="button" onClick={async () => {
                  const r = await resendConfirmation(email.trim().toLowerCase())
                  setConfirmNote(r.ok ? L('بعتنالك رسالة التأكيد تاني، بص على الـSpam كمان.', 'Confirmation re-sent; check spam too.') : errText(r.error))
                }}>{L('ابعت رسالة التأكيد تاني', 'Re-send confirmation')}</button>
              </div>
            )}
            {err && <p className="authw-err">{err}</p>}
            {err && /كود|واتساب|code|WhatsApp/i.test(err) && (
              <p className="authw-hint">
                <a href={WHATSAPP_URL} target="_blank" rel="noreferrer">
                  {L(`اطلب كود جديد من مينا على واتساب ${WHATSAPP_DISPLAY}`, `Ask Mina for a new code on WhatsApp ${WHATSAPP_DISPLAY}`)}
                </a>
              </p>
            )}

            <div className="authw-links">
              {mode === 'in' && !forgot && <button onClick={() => { setForgot(true); setErr('') }}>{L('نسيت الباسورد؟', 'Forgot password?')}</button>}
              {forgot && <button onClick={() => { setForgot(false); setResetSent(false); setErr('') }}>{L('رجوع للدخول', 'Back to sign in')}</button>}
              {!forgot && (
                <button onClick={() => switchMode(mode === 'in' ? 'up' : 'in')}>
                  {mode === 'in' ? L('معنديش حساب', 'No account yet') : L('عندي حساب', 'I have an account')}
                </button>
              )}
            </div>
        </div>
      </div>
    </div>
  )
}

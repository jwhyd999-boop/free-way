import { useEffect, useState } from 'react'
import { Icon } from '../../design/icons'
import { Btn } from '../../design/primitives'
import { useAuth, isGmail, looksLikeEmail, passwordStrength } from '../../auth'
import { installSessionRestore } from '../../sessionVault'
import { flush, pullAll } from '../../sync'
import { WHATSAPP_DISPLAY, WHATSAPP_URL } from '../../invite'
import { inviteSummary, resendConfirmation } from '../../cloud'
import './auth.css'

/** The Arabic the user actually sees for each error the auth store returns. */
const ERR: Record<string, string> = {
  'gmail-only': 'التسجيل بجيميل بس دلوقتي.',
  'short-password': 'كلمة السر لازم ٨ حروف على الأقل.',
  'invite-bad': 'كود الدعوة مش صح.',
  'invite-used': 'الكود ده اتستخدم قبل كده.',
  'no-rpc': 'التحقق من الكود مش متاح دلوقتي. جرّب بعد شوية، أو كلّم مينا على واتساب.',
  'invite-check-unavailable': 'مش قادرين نتحقق من الكود دلوقتي. جرّب بعد شوية، أو كلّم مينا على واتساب.',
  'invite-required': 'التسجيل بكود دعوة بس. اعمل حساب جديد بالكود اللي معاك.',
  'bad-email': 'اكتب بريد صح.',
  'mail-limit': 'بعتنالك رسايل كتير. استنى شوية وجرّب تاني.',
  'mail-failed': 'الرسالة مبعتتش. جرّب تاني.',
  'no-account': 'مفيش حساب مفتوح.',
  'invalid-credentials': 'البريد أو كلمة السر مش مظبوطين.',
  'email-not-confirmed': 'لازم تأكد بريدك الأول من الرسالة اللي بعتناها.',
  offline: 'مفيش نت. جرّب لما الاتصال يرجع.',
  'current-required': 'اكتب كلمة السر الحالية الأول.',
  'current-wrong': 'كلمة السر الحالية مش مظبوطة.',
  'same-password': 'الجديدة زي الحالية بالظبط.'
}

const say = (error?: string) => (error ? ERR[error] ?? error : '')

type Mode = 'in' | 'up' | 'forgot'

export function AuthGate({ children }: { children: React.ReactNode }) {
  const ready = useAuth(s => s.ready)
  const user = useAuth(s => s.user)
  const claimGate = useAuth(s => s.claimGate)
  const init = useAuth(s => s.init)
  const checkClaim = useAuth(s => s.checkClaim)

  useEffect(() => {
    // a session that survived an uninstall is restored before deciding
    // whether to show the sign-in screen
    if (!ready) void installSessionRestore().then(() => init()).catch(() => init())
  }, [ready, init])

  // opening the app catches up with the server: push what queued offline,
  // then pull what changed on other devices. Once per account per mount.
  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    let alive = true
    void (async () => {
      await flush().catch(() => undefined)
      if (alive) await pullAll().catch(() => undefined)
    })()
    const onOnline = () => void pullAll().catch(() => undefined)
    window.addEventListener('online', onOnline)
    return () => {
      alive = false
      window.removeEventListener('online', onOnline)
    }
  }, [userId])

  // asked in the background: a claim check must never hold the app hostage
  useEffect(() => {
    if (user && claimGate === 'unknown') void checkClaim()
    const onOnline = () => {
      if (useAuth.getState().user && useAuth.getState().claimGate === 'unknown') void checkClaim()
    }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [user, claimGate, checkClaim])

  if (!ready) {
    return (
      <div className="fw-auth">
        <span className="fw-auth__kicker">FREE WAY</span>
        <p className="fw-auth__hint">بفتح حسابك…</p>
      </div>
    )
  }
  if (!user) return <AuthScreen />
  // mandatory: nothing of the app renders until the server (or a previous
  // server verification for this exact account) says this is a member
  if (claimGate === 'needed') return <ClaimScreen />
  if (claimGate !== 'ok') return <GateWait unavailable={claimGate === 'unavailable'} />
  return <>{children}</>
}

export function AuthScreen() {
  const signIn = useAuth(s => s.signIn)
  const signUp = useAuth(s => s.signUp)
  const reset = useAuth(s => s.resetPassword)

  const [mode, setMode] = useState<Mode>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [needsConfirm, setNeedsConfirm] = useState(false)

  const score = passwordStrength(password)
  const strength = { score, label: ['ضعيفة', 'ضعيفة', 'مقبولة', 'قوية', 'قوية جدًا'][score] ?? 'ضعيفة' }

  const submit = async () => {
    if (busy) return
    setError('')
    setDone('')
    const mail = email.trim().toLowerCase()

    if (mode === 'forgot') {
      if (!looksLikeEmail(mail)) return setError(say('bad-email'))
      setBusy(true)
      const r = await reset(mail)
      setBusy(false)
      if (!r.ok) return setError(say('error' in r ? r.error : undefined))
      return setDone('بعتنالك لينك على بريدك. افتحه واختار كلمة سر جديدة، وبعدها ارجع سجّل دخول من هنا.')
    }

    if (!looksLikeEmail(mail)) return setError(say('bad-email'))
    if (mode === 'up' && !isGmail(mail)) return setError(say('gmail-only'))
    if (password.length < 8) return setError(say('short-password'))
    if (mode === 'up' && !code.trim()) return setError('محتاج كود الدعوة اللي وصلك.')

    setBusy(true)
    const r = mode === 'in' ? await signIn(mail, password) : await signUp(mail, password, code.trim())
    setBusy(false)
    if (!r.ok) return setError(say('error' in r ? r.error : undefined))
    if (mode === 'up' && 'needsConfirm' in r && r.needsConfirm) {
      setNeedsConfirm(true)
      return setDone('اتعمل الحساب وكودك اتفعّل. بص على بريدك وأكّد الرسالة، وبعدها سجّل دخول بنفس الإيميل والباسورد.')
    }
  }

  const title = mode === 'in' ? 'ادخل على حسابك' : mode === 'up' ? 'حساب جديد' : 'استعادة كلمة السر'
  const cta = mode === 'in' ? 'دخول' : mode === 'up' ? 'اعمل الحساب' : 'ابعت لينك الاستعادة'

  return (
    <div className="fw-auth">
      <span className="fw-auth__kicker">FREE WAY</span>
      <h1 className="fw-auth__title">{title}</h1>
      <p className="fw-auth__hint">
        {mode === 'in'
          ? 'بياناتك بتتزامن مع حسابك، فتلاقيها على أي جهاز.'
          : mode === 'up'
            ? 'التسجيل بكود دعوة. من غيره مفيش حساب جديد.'
            : 'هنبعت لينك على بريدك تختار منه كلمة سر جديدة.'}
      </p>

      <div className="fw-auth__form">
        <label className="fw-auth__lbl" htmlFor="auth-email">
          البريد
        </label>
        <input
          id="auth-email"
          className="fw-input"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="name@gmail.com"
          inputMode="email"
          autoComplete="email"
          dir="ltr"
        />

        {mode !== 'forgot' && (
          <>
            <label className="fw-auth__lbl" htmlFor="auth-pass">
              كلمة السر
            </label>
            <input
              id="auth-pass"
              className="fw-input"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              dir="ltr"
            />
            {mode === 'up' && password.length > 0 && (
              <div className="fw-auth__strength" aria-label={`قوة كلمة السر ${strength.score} من 4`}>
                {[0, 1, 2, 3].map(i => (
                  <i key={i} className={i < strength.score ? 'on' : ''} />
                ))}
                <span>{strength.label}</span>
              </div>
            )}
          </>
        )}

        {mode === 'up' && (
          <>
            <label className="fw-auth__lbl" htmlFor="auth-code">
              كود الدعوة
            </label>
            <input
              id="auth-code"
              className="fw-input"
              value={code}
              onChange={e => setCode(e.target.value)}
              placeholder="INVITE-CODE"
              dir="ltr"
            />
          </>
        )}

        {error && (
          <p className="fw-auth__err" role="alert">
            {error}
          </p>
        )}
        {done && (
          <p className="fw-auth__ok" role="status">
            {done}
          </p>
        )}
        {needsConfirm && (
          <button
            type="button"
            className="fw-auth__page"
            onClick={async () => {
              const r = await resendConfirmation(email.trim().toLowerCase())
              setDone(r.ok ? 'بعتنالك رسالة التأكيد تاني. بص على بريدك والـSpam.' : say(r.error))
            }}
          >
            ابعت رسالة التأكيد تاني
          </button>
        )}
        {error && /كود|واتساب/.test(error) && (
          <a className="fw-auth__page" href={WHATSAPP_URL} target="_blank" rel="noreferrer">
            اطلب كود جديد من مينا على واتساب {WHATSAPP_DISPLAY}
          </a>
        )}

        <Btn kind="primary" className="fw-btn--block" onClick={() => void submit()} disabled={busy}>
          {busy ? 'لحظة…' : cta}
        </Btn>
      </div>

      <div className="fw-auth__links">
        {mode === 'in' && (
          <>
            <button type="button" onClick={() => setMode('up')}>
              عندي كود دعوة
            </button>
            <button type="button" onClick={() => setMode('forgot')}>
              نسيت كلمة السر
            </button>
          </>
        )}
        {mode !== 'in' && (
          <button type="button" onClick={() => setMode('in')}>
            رجوع للدخول
          </button>
        )}
      </div>

      {mode === 'forgot' && (
        <a className="fw-auth__page" href="reset.html">
          <Icon.brand size={14} /> صفحة تعيين كلمة السر
        </a>
      )}
    </div>
  )
}

/** Shown only when the server says this account has not redeemed a code yet. */
function ClaimScreen() {
  const redeem = useAuth(s => s.redeemClaim)
  const signOut = useAuth(s => s.signOut)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [left, setLeft] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    inviteSummary().then(s => { if (alive && s) setLeft(s.left) }).catch(() => {})
    return () => { alive = false }
  }, [])

  const go = async () => {
    if (busy || !code.trim()) return
    setBusy(true)
    setError('')
    const r = await redeem(code.trim())
    setBusy(false)
    if (!r.ok) return setError(say(r.error))
    // a small celebration, loaded only at this moment (canvas-confetti, ISC)
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      import('canvas-confetti')
        .then(m => m.default({ particleCount: 90, spread: 75, origin: { y: 0.65 }, colors: ['#E0A44B', '#2DD4BF', '#F5EFE6'] }))
        .catch(() => {})
    }
  }

  return (
    <div className="fw-auth">
      <span className="fw-auth__kicker">FREE WAY</span>
      <h1 className="fw-auth__title">كود الدعوة</h1>
      <p className="fw-auth__hint">
        حسابك لسه محتاج كود دعوة يتفعّل بيه. الكود بيتستخدم مرة واحدة بس، ومن غيره التطبيق مش هيفتح.
        {left !== null && (left > 0 ? ` فاضل ${left} من 10 أماكن.` : ' الأماكن العشرة خلصت.')}
      </p>
      <div className="fw-auth__form">
        <input
          className="fw-input"
          value={code}
          onChange={e => setCode(e.target.value)}
          placeholder="اكتب الكود"
          aria-label="كود الدعوة"
          dir="ltr"
        />
        {error && (
          <p className="fw-auth__err" role="alert">
            {error}
          </p>
        )}
        <Btn kind="primary" className="fw-btn--block" onClick={() => void go()} disabled={busy || !code.trim()}>
          {busy ? 'بيتحقق…' : 'فعّل الكود وافتح التطبيق'}
        </Btn>
        <a className="fw-auth__page" href={WHATSAPP_URL} target="_blank" rel="noreferrer">
          معنديش كود / الكود مش شغال — كلّم مينا على واتساب {WHATSAPP_DISPLAY}
        </a>
      </div>
      <div className="fw-auth__links">
        <button type="button" onClick={signOut}>
          حساب تاني
        </button>
      </div>
    </div>
  )
}


/** Checking, or the server could not be asked and this account was never
    verified here: the app stays closed, with a way to retry or ask Mina. */
function GateWait({ unavailable }: { unavailable: boolean }) {
  const checkClaim = useAuth(s => s.checkClaim)
  const signOut = useAuth(s => s.signOut)
  return (
    <div className="fw-auth">
      <span className="fw-auth__kicker">FREE WAY</span>
      <h1 className="fw-auth__title">{unavailable ? 'مش قادرين نتحقق من حسابك' : 'بنتحقق من حسابك…'}</h1>
      <p className="fw-auth__hint">
        {unavailable
          ? 'التطبيق بيفتح بكود دعوة بس، والتحقق محتاج اتصال بالسيرفر. اتأكد من النت وجرّب تاني، أو كلّم مينا.'
          : 'لحظة واحدة.'}
      </p>
      {unavailable && (
        <div className="fw-auth__form">
          <Btn kind="primary" className="fw-btn--block" onClick={() => void checkClaim()}>
            جرّب تاني
          </Btn>
          <a className="fw-auth__page" href={WHATSAPP_URL} target="_blank" rel="noreferrer">
            كلّم مينا على واتساب {WHATSAPP_DISPLAY}
          </a>
        </div>
      )}
      <div className="fw-auth__links">
        <button type="button" onClick={signOut}>
          حساب تاني
        </button>
      </div>
    </div>
  )
}

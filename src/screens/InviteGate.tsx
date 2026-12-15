import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { useApp } from '../store'
import { isValidCode } from '../cloud'
import { spots } from '../entitlement'

/**
 * The entry gate. An account that has not redeemed an invite code never reaches a
 * screen of the app: this is not the launch offer, it cannot be dismissed, and it
 * has no back button. The server decides whether a code is real and unused.
 */
export function InviteGate() {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const redeemClaim = useAuth(s => s.redeemClaim)
  const signOut = useAuth(s => s.signOut)
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [closed, setClosed] = useState(false)

  // ten places, then the door shuts: the number comes from the server, never from the app
  useEffect(() => {
    let alive = true
    spots().then(s => { if (alive && s.live && s.left <= 0) setClosed(true) }).catch(() => {})
    return () => { alive = false }
  }, [])

  const go = async () => {
    setErr('')
    if (!isValidCode(code)) { setErr(L('الكود شكله مش صح — زي FW-XXXX-XXXX', 'That does not look like a code — FW-XXXX-XXXX')); return }
    setBusy(true)
    try {
      const r = await redeemClaim(code)
      if (!r.ok) {
        setErr(
          r.error === 'invite-used' ? L('الكود ده اتستخدم خلاص', 'That code is already used')
            : r.error === 'no-rpc' ? L('التحقق مش متاح دلوقتي، جرب تاني بعد شوية', 'The check is not available right now, try again shortly')
              : L('الكود مش صح، راجع الكود اللي معاك', 'That code is not valid')
        )
      }
    } finally { setBusy(false) }
  }

  return (
    <div className="fw-gate" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <main className="main">
        <div className="screen">
          <div className="screen-in">
            <section className="fw-card" style={{ marginTop: '10vh', padding: 22 }}>
              <h3 style={{ margin: 0, fontSize: 20 }}>{closed ? L('التسجيل مقفول', 'Registration is closed') : L('كود الدعوة مطلوب', 'An invite code is required')}</h3>
              <p className="sub" style={{ marginTop: 8, lineHeight: 1.7 }}>
                {closed
                  ? L('الأماكن العشرة الأولى اتاخدت. للاشتراك تواصل مع المسؤول على 01282676848.',
                      'The first ten places are taken. To subscribe, contact the admin on 01282676848.')
                  : L('FREE WAY مفتوح بالدعوة بس. اكتب الكود اللي معاك عشان تفتح التطبيق — من غير كود مفيش دخول.',
                      'FREE WAY is invite only. Enter your code to open the app — without one there is no entry.')}
              </p>
              {closed && (
                <a className="fw-btn primary block" style={{ marginTop: 14, textAlign: 'center', textDecoration: 'none' }}
                   href="https://wa.me/201282676848?text=%D9%85%D8%B3%D8%A7%D8%A1%20%D8%A7%D9%84%D8%AE%D9%8A%D8%B1%20%D8%B9%D8%A7%D9%8A%D8%B2%20%D8%A7%D8%B4%D8%AA%D8%B1%D9%83%20%D9%81%D9%8A%20FREE%20WAY"
                   target="_blank" rel="noreferrer">
                  {L('كلّم المسؤول على واتساب', 'Message the admin on WhatsApp')}
                </a>
              )}
              {!closed && <input
                value={code}
                onChange={e => setCode(e.target.value.toUpperCase())}
                placeholder="FW-XXXX-XXXX"
                dir="ltr"
                autoCapitalize="characters"
                inputMode="text"
                style={{
                  width: '100%', marginTop: 16, padding: '14px 16px', fontSize: 17, letterSpacing: 2,
                  textAlign: 'center', borderRadius: 'var(--r-xl)', border: '1px solid var(--line)',
                  background: 'var(--surface)', color: 'var(--text)',
                }}
              />}
              {err && <p className="sub" style={{ color: '#C0392B', marginTop: 10 }}>{err}</p>}
              {!closed && (
                <button className="fw-btn primary block" style={{ marginTop: 16 }} onClick={go} disabled={busy}>
                  {busy ? L('بنتحقق…', 'Checking…') : L('افتح التطبيق', 'Open the app')}
                </button>
              )}
              <button className="fw-btn ghost block" style={{ marginTop: 8 }} onClick={() => signOut()}>
                {L('حساب تاني', 'Use another account')}
              </button>
            </section>
          </div>
        </div>
      </main>
    </div>
  )
}

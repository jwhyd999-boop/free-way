import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { useT } from '../ui'
import { checkPin, msUntilNextTry, noteFailure, noteSuccess } from '../lock'
import { FwIcon } from '../icons'

export function Lock({ onUnlock, onForgot }: { onUnlock: () => void; onForgot: () => void }) {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const hash = useApp(s => s.settings.pin)
  const [pin, setPin] = useState('')
  const [bad, setBad] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const press = (d: string) => {
    if (busy) return
    if (msg) setMsg('')
    setPin(p => (p.length >= 6 ? p : p + d))
  }

  useEffect(() => {
    if (pin.length < 4 || !hash) return
    let alive = true
    const wait = msUntilNextTry()
    if (wait > 0) {
      setPin('')
      setMsg(lang === 'ar' ? `استنى ${Math.ceil(wait / 1000)} ثانية` : `Wait ${Math.ceil(wait / 1000)}s`)
      return
    }
    setBusy(true)
    checkPin(pin, hash).then(r => {
      if (!alive) return
      setBusy(false)
      if (r.ok) {
        noteSuccess()
        // an old single-hash PIN is upgraded the first time it is entered correctly
        if (r.upgraded) void useApp.getState().saveSettings({ pin: r.upgraded })
        onUnlock()
        return
      }
      noteFailure()
      setBad(b => b + 1)
      setPin('')
      setMsg(lang === 'ar' ? 'الرقم مش مظبوط، جرب تاني' : 'Wrong PIN, try again')
    })
    return () => { alive = false }
  }, [pin, hash, onUnlock, lang])

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
  return (
    <div className="lockwrap">
      <div className="lockcard">
        <div className="lockbrand">FREE WAY</div>
        <p className="muted" style={{ fontSize: 13, marginTop: 2 }}>
          {lang === 'ar' ? 'ادخل رقم القفل' : 'Enter your PIN'}
        </p>
        <div className={'lockdots' + (bad ? ' bad' : '')} key={bad}>
          {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
            <i key={i} className={i < pin.length ? 'on' : ''} />
          ))}
        </div>
        {msg && <p className="lockerr" role="alert" style={{ marginTop: 0 }}>{msg}</p>}
        <div className="lockpad">
          {keys.map(k => <button key={k} className="lockkey" onClick={() => press(k)}>{k}</button>)}
          <button className="lockkey ghost" onClick={() => setPin(p => p.slice(0, -1))} aria-label="back">
            <FwIcon name="arrowLeft" size={16} />
          </button>
          <button className="lockkey" onClick={() => press('0')}>0</button>
          <button className="lockkey ghost" onClick={() => setPin('')} aria-label="clear">
            <FwIcon name="x" size={16} />
          </button>
        </div>
        <button className="linkish lock-forgot" onClick={onForgot}>
          {lang === 'ar' ? 'نسيت الرقم؟' : 'Forgot the PIN?'}
        </button>
      </div>
      <p className="muted" style={{ fontSize: 11.5, textAlign: 'center', marginTop: 14 }}>
        {lang === 'ar' ? 'الرقم متخزن على جهازك بس، ومش بيتبعت للسيرفر.' : 'The PIN stays on your device and is never sent to the server.'}
      </p>
      <span className="sr-only">{t('settings')}</span>
    </div>
  )
}

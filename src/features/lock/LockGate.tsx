import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../../design/icons'
import { useSettings } from '../../data/live'
import { useUi } from '../../app/ui'
import { saveSettings } from '../../data/repo'
import { RELOCK_MS, checkPin, msUntilNextTry, noteFailure, noteSuccess } from '../../lock'
import './lock.css'

/**
 * The PIN gate in front of the rebuilt shell.
 * No PIN set means no gate: the app opens the way the user left it.
 */
export function useLock() {
  const settings = useSettings()
  const unlocked = useUi(s => s.appUnlocked)
  const markUnlocked = useUi(s => s.markUnlocked)
  const markLocked = useUi(s => s.markLocked)
  const [hiddenAt, setHiddenAt] = useState<number | null>(null)

  // coming back to the app after a while asks for the PIN again
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') setHiddenAt(Date.now())
      else if (hiddenAt && Date.now() - hiddenAt > RELOCK_MS) {
        markLocked()
        setHiddenAt(null)
      }
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [hiddenAt, markLocked])

  const locked = Boolean(settings?.pin) && !unlocked
  return { locked, settings, unlock: markUnlocked }
}

export function LockScreen({ pin, onUnlock }: { pin: string; onUnlock: () => void }) {
  const [entry, setEntry] = useState('')
  const [busy, setBusy] = useState(false)
  const [bad, setBad] = useState(0)
  const [msg, setMsg] = useState('')

  const press = (d: string) => {
    if (busy) return
    setMsg('')
    setEntry(p => (p.length >= 6 ? p : p + d))
  }

  const check = useCallback(
    async (value: string) => {
      const wait = msUntilNextTry()
      if (wait > 0) {
        setEntry('')
        setMsg(`استنى ${Math.ceil(wait / 1000)} ثانية`)
        return
      }
      setBusy(true)
      const result = await checkPin(value, pin)
      setBusy(false)
      if (result.ok) {
        noteSuccess()
        // an old single-hash PIN is upgraded the first time it is entered correctly
        if (result.upgraded) void saveSettings({ pin: result.upgraded })
        onUnlock()
        return
      }
      noteFailure()
      setBad(b => b + 1)
      setEntry('')
      setMsg('الرقم مش مظبوط، جرّب تاني')
    },
    [pin, onUnlock]
  )

  useEffect(() => {
    if (entry.length < 4) return
    void check(entry)
  }, [entry, check])

  return (
    <div className="fw-lock">
      <div className="fw-lock__brand">
        <Icon.brand size={18} />
        <span>FREE WAY</span>
      </div>
      <p className="fw-lock__hint">ادخل رقم القفل</p>

      <div className={`fw-lock__dots${bad ? ' is-bad' : ''}`} key={bad} aria-label="خانات الرقم">
        {Array.from({ length: Math.max(4, entry.length) }, (_, i) => (
          <i key={i} className={i < entry.length ? 'on' : ''} />
        ))}
      </div>

      <div className="fw-lock__msg" role="status">
        {busy ? 'بتحقق…' : msg}
      </div>

      <div className="fw-lock__pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
          <button key={d} type="button" className="fw-lock__key" onClick={() => press(d)} aria-label={d}>
            {d}
          </button>
        ))}
        <button
          type="button"
          className="fw-lock__key fw-lock__key--soft"
          onClick={() => setEntry('')}
          aria-label="امسح"
        >
          مسح
        </button>
        <button type="button" className="fw-lock__key" onClick={() => press('0')} aria-label="0">
          0
        </button>
        <button
          type="button"
          className="fw-lock__key fw-lock__key--soft"
          onClick={() => setEntry(p => p.slice(0, -1))}
          aria-label="امسح رقم"
        >
          ⌫
        </button>
      </div>

      <a className="fw-lock__forgot" href="reset.html">
        نسيت الرقم؟
      </a>
    </div>
  )
}

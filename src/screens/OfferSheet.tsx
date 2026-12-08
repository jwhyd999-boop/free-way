import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { Sheet } from '../ui'
import { SuccessCheck, haptic, useCountUp } from '../SuccessCheck'
import { TOTAL_SPOTS, WHATSAPP_URL, claimSpot, spotsLeft } from '../entitlement'

type Phase = 'idle' | 'busy' | 'done' | 'full' | 'error'

function Tick() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 12.5 10.5 17 18 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Ten segments; the claimed ones light up one after the other. */
function SpotMeter({ left, delay = 0, rtl }: { left: number | null; delay?: number; rtl: boolean }) {
  const taken = left === null ? 0 : Math.max(0, Math.min(TOTAL_SPOTS, TOTAL_SPOTS - left))
  return (
    <div className="offer-meter" role="img" aria-label={`${taken} / ${TOTAL_SPOTS}`}>
      {Array.from({ length: TOTAL_SPOTS }, (_, i) => {
        // the meter is laid out left-to-right on purpose, so RTL fills from the right end
        const filled = rtl ? i >= TOTAL_SPOTS - taken : i < taken
        const order = rtl ? TOTAL_SPOTS - 1 - i : i
        return <span key={i} className={'offer-seg' + (filled ? ' on' : '')} style={{ animationDelay: `${delay + order * 45}ms` }} />
      })}
    </div>
  )
}

export function OfferSheet({ open, onClose, full, onSkip, onClaimed }: {
  open: boolean
  onClose: () => void
  /** full screen after sign-in; the bottom sheet version opens from settings and the today card */
  full?: boolean
  onSkip?: () => void
  onClaimed?: () => void
}) {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  // Latin digits read cleaner than Arabic-Indic at display sizes in this typeface
  const N = (v: number | string) => String(v)
  const [code, setCode] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [left, setLeft] = useState<number | null>(null)
  const [spot, setSpot] = useState(0)
  const [note, setNote] = useState('')
  const counted = useCountUp(spot)
  const shownLeft = useCountUp(left ?? 0, 500)

  useEffect(() => {
    if (!open) return
    setPhase('idle'); setNote(''); setCode('')
    spotsLeft().then(setLeft).catch(() => setLeft(null))
  }, [open])

  const claim = async () => {
    haptic(10)
    setPhase('busy')
    const r = await claimSpot(code)
    if (r.ok) {
      setSpot(r.spot); setLeft(r.left); setPhase('done')
      onClaimed?.()
      haptic([14, 40, 18])
      setNote(r.provisional ? L('محجوز على جهازك لحد ما السيرفر يأكد', 'Held on your device until the server confirms') : '')
    } else if (r.reason === 'full') {
      setPhase('full')
      haptic([20, 60, 20])
    } else {
      setPhase('error')
      haptic([18, 50, 18])
      setNote(r.reason === 'already' ? L('الكود ده اتحصّل قبل كده', 'That code was already claimed') : L('الكود مش صحيح', 'That code is not valid'))
    }
  }

  const content = phase === 'done' ? (
        <div className="offer-done">
          <div className="offer-done-badge">
            <SuccessCheck />
          </div>
          <h3>{L('العرض اتحصّل', 'Offer claimed')}</h3>
          <p className="offer-done-label">{L('أنت المشترك رقم', 'You are member number')}</p>
          <p className="offer-big">
            <b>{N(counted)}</b>
            <span>{L('من', 'of')} {N(TOTAL_SPOTS)}</span>
          </p>
          <SpotMeter left={left} delay={220} rtl={lang === 'ar'} />
          <p className="offer-note">
            {L(`فاضل ${N(left ?? 0)} أماكن من ${N(TOTAL_SPOTS)}`, `${left ?? 0} of ${TOTAL_SPOTS} spots left`)}
          </p>
          {note && <p className="offer-note muted">{note}</p>}
          <button className="btn primary block" onClick={onClose}>{L('تمام', 'Done')}</button>
        </div>
      ) : (
        <div className="offer-body">
          <div className="offer-hero">
            <span className="offer-hero-eyebrow">{L(`عرض الإطلاق · ${N(TOTAL_SPOTS)} أماكن`, `Launch offer · ${TOTAL_SPOTS} spots`)}</span>
            <h3>{L('سنة كاملة مجانًا', 'A full year, free')}</h3>
            <p>{L('كل الميزات مفتوحة من أول يوم، ومفيش إعلانات.', 'Every feature open from day one, no ads.')}</p>
          </div>

          <div className="offer-count">
            <p className="offer-count-line">
              {left === null
                ? L('بنجهّز الأماكن…', 'Checking the spots…')
                : left === 0
                  ? L('الأماكن العشرة خلصت', 'All ten spots are gone')
                  : <>{L('فاضل', 'Only')} <b>{N(shownLeft)}</b> {L('من', 'of')} {N(TOTAL_SPOTS)} {L('أماكن', 'spots left')}</>}
            </p>
            <SpotMeter left={left} rtl={lang === 'ar'} />
          </div>

          <div className="offer-perks">
            <span className="offer-perk"><i><Tick /></i>{L('كل الميزات', 'Everything unlocked')}</span>
            <span className="offer-perk"><i><Tick /></i>{L('مفيش إعلانات', 'No ads')}</span>
            <span className="offer-perk"><i><Tick /></i>{L('تفعيل فوري', 'Instant')}</span>
          </div>

          {phase === 'full' ? (
            <>
              <p className="offer-note">{L('الأماكن العشرة خلصت. ابعتلنا على واتساب وندبّرها.', 'The ten spots are gone. Message us on WhatsApp and we will sort it out.')}</p>
              <a className="btn primary block" href={WHATSAPP_URL} target="_blank" rel="noreferrer">
                {L('كلّمنا على واتساب', 'Message us on WhatsApp')}
              </a>
            </>
          ) : (
            <>
              <label className="authv2-field offer-field">
                <span>{L('كود الدعوة', 'Invite code')}</span>
                <input
                  value={code}
                  onChange={e => setCode(e.target.value.toUpperCase())}
                  placeholder="FW-XXXX"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  dir="ltr"
                />
              </label>
              <button
                className="btn primary block offer-cta"
                disabled={phase === 'busy' || code.trim().length < 4}
                onClick={claim}
              >
                {phase === 'busy' ? L('لحظة…', 'One moment…') : L('تحصيل العرض', 'Claim the offer')}
              </button>
              <p className="offer-note muted" style={{ fontSize: 11.5 }}>
                {L('الحجز محلي على جهازك لحد ما يتأكد من السيرفر.', 'The claim is kept on your device until the server confirms it.')}
              </p>
              {note && <p className="offer-note offer-shake">{note}</p>}
            </>
          )}
        </div>
      )

  if (!open) return null
  if (full) {
    return (
      <div className="offer-full" role="dialog" aria-modal="true" aria-label={L('عرض الإطلاق', 'Launch offer')}>
        <div className="offer-full-inner">
          {content}
          <button className="offer-skip" onClick={onSkip}>{L('مش دلوقتي', 'Not now')}</button>
        </div>
      </div>
    )
  }
  return (
    <Sheet open={open} onClose={onClose} title={L('عرض الإطلاق', 'Launch offer')}>
      {content}
    </Sheet>
  )
}

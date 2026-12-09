import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { Sheet } from '../ui'
import { SuccessCheck, haptic, useCountUp } from '../SuccessCheck'
import { TOTAL_SPOTS, WHATSAPP_URL, spots } from '../entitlement'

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

/**
 * The launch offer screen. The spot was taken on the server when the account was
 * created with an invite code, so this screen reports it: the place is reserved,
 * and the counter is the server's count. It cannot be skipped.
 */
export function OfferSheet({ open, onClose, full }: {
  open: boolean
  onClose: () => void
  /** full screen after sign-in; the bottom sheet version opens from settings and the today card */
  full?: boolean
}) {
  const lang = useApp(s => s.settings.lang)
  // "your spot is taken" is only true for an account that redeemed an invite code
  const claimed = useApp(s => s.settings.offerClaimed)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  // Latin digits read cleaner than Arabic-Indic at display sizes in this typeface
  const N = (v: number | string) => String(v)
  const [left, setLeft] = useState<number | null>(null)
  const [used, setUsed] = useState(0)
  const [total, setTotal] = useState(TOTAL_SPOTS)
  const [live, setLive] = useState(true)
  const counted = useCountUp(used)
  const shownLeft = useCountUp(left ?? 0, 500)

  useEffect(() => {
    if (!open) return
    let alive = true
    spots().then(s => {
      if (!alive) return
      setLeft(s.left); setUsed(s.used); setTotal(s.total || TOTAL_SPOTS); setLive(s.live)
    }).catch(() => { if (alive) setLive(false) })
    return () => { alive = false }
  }, [open])

  useEffect(() => { if (open) haptic(8) }, [open])

  const done = (
    <div className="offer-body">
      <div className="offer-done">
        <SuccessCheck />
        <h3>{L('العرض اتحصّل', 'Your spot is taken')}</h3>
        {used > 0 && (
          <>
            <p className="offer-note muted">{L('أنت المشترك رقم', 'You are member number')}</p>
            <p className="offer-count-line">
              <b>{N(counted)}</b> <span>{L('من', 'of')} {N(total)}</span>
            </p>
          </>
        )}
        <SpotMeter left={left} delay={220} rtl={lang === 'ar'} />
        <p className="offer-note">
          {left === null
            ? L('بنجهّز العدد…', 'Checking the count…')
            : L(`فاضل ${N(left)} من ${N(total)}`, `${left} of ${total} spots left`)}
        </p>
        <button className="btn primary block" onClick={onClose}>{L('تمام', 'Done')}</button>
      </div>
    </div>
  )

  const body = (
    <div className="offer-body">
      <div className="offer-hero">
        <span className="offer-hero-eyebrow">{L(`عرض الإطلاق · ${N(total)} أماكن`, `Launch offer · ${total} spots`)}</span>
        <h3>{L('سنة كاملة مجانًا', 'A full year, free')}</h3>
        <p>{L('كل الميزات مفتوحة من أول يوم، ومفيش إعلانات.', 'Every feature open from day one, no ads.')}</p>
      </div>

      <div className="offer-count">
        <p className="offer-count-line">
          {left === null
            ? L('بنجهّز الأماكن…', 'Checking the spots…')
            : !live
              ? L('العدد مش متاح دلوقتي — محتاج نت', 'The count is not available right now')
              : left === 0
                ? L('الأماكن العشرة خلصت', 'All ten spots are gone')
                : <>{L('فاضل', 'Only')} <b>{N(shownLeft)}</b> {L('من', 'of')} {N(total)} {L('أماكن', 'spots left')}</>}
        </p>
        <SpotMeter left={left} rtl={lang === 'ar'} />
      </div>

      <div className="offer-perks">
        <span className="offer-perk"><i><Tick /></i>{L('كل الميزات', 'Everything unlocked')}</span>
        <span className="offer-perk"><i><Tick /></i>{L('مفيش إعلانات', 'No ads')}</span>
        <span className="offer-perk"><i><Tick /></i>{L('تفعيل فوري', 'Instant')}</span>
      </div>

      {live && left === 0 ? (
        <>
          <p className="offer-note">{L('الأماكن العشرة خلصت. ابعتلنا على واتساب وندبّرها.', 'The ten spots are gone. Message us on WhatsApp and we will sort it out.')}</p>
          <a className="btn primary block" href={WHATSAPP_URL} target="_blank" rel="noreferrer">
            {L('كلّمنا على واتساب', 'Message us on WhatsApp')}
          </a>
        </>
      ) : (
        <>
          {!live && <p className="offer-note muted">{L('مفيش اتصال — العدد هيظهر أول ما النت يرجع', 'No connection — the count shows once you are back online')}</p>}
          <button className="btn primary block offer-cta" onClick={() => { haptic(10); onClose() }}>
            {L('تمام', 'Got it')}
          </button>
        </>
      )}
    </div>
  )

  if (!open) return null
  if (full) {
    return (
      <div className="offer-full" role="dialog" aria-modal="true">
        <div className="offer-full-inner">
          {claimed ? done : body}
        </div>
      </div>
    )
  }
  return (
    <Sheet open={open} onClose={onClose} title={L('عرض الإطلاق', 'Launch offer')}>
      {body}
    </Sheet>
  )
}

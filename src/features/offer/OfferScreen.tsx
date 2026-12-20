import { useEffect, useState } from 'react'
import { Btn } from '../../design/primitives'
import { useSettings } from '../../data/live'
import { saveSettings } from '../../data/repo'
import { TOTAL_SPOTS, WHATSAPP_URL, spots } from '../../entitlement'
import './offer.css'

const NUM = (v: number) => String(v)

/** Ten segments; the claimed ones light up from the right in Arabic. */
function SpotMeter({ left, total = TOTAL_SPOTS }: { left: number | null; total?: number }) {
  const spots = Math.max(1, total)
  const taken = left === null ? 0 : Math.max(0, Math.min(spots, spots - left))
  return (
    <div className="fw-offer__meter" role="img" aria-label={`${taken} / ${spots}`}>
      {Array.from({ length: spots }, (_, i) => {
        // the meter runs right-to-left like the rest of the app
        const order = spots - 1 - i
        const filled = order >= spots - taken
        return <span key={i} className={`fw-offer__seg${filled ? ' on' : ''}`} style={{ animationDelay: `${order * 45}ms` }} />
      })}
    </div>
  )
}

/**
 * The launch offer. The spot is counted on the server when an account redeems an
 * invite code, so this screen only reports it: the number of places left is the
 * server's, never a number the app made up.
 */
export function OfferScreen({ open, onClose }: { open: boolean; onClose: () => void }) {
  const settings = useSettings()
  const [left, setLeft] = useState<number | null>(null)
  const [used, setUsed] = useState(0)
  const [total, setTotal] = useState(TOTAL_SPOTS)
  const [live, setLive] = useState(true)

  useEffect(() => {
    if (!open) return
    let alive = true
    spots()
      .then(s => {
        if (!alive) return
        setLeft(s.left)
        setUsed(s.used)
        setTotal(s.total || TOTAL_SPOTS)
        setLive(s.live)
      })
      .catch(() => alive && setLive(false))
    return () => {
      alive = false
    }
  }, [open])

  if (!open) return null

  const claimed = Boolean(settings?.offerClaimed)
  const done = () => {
    void saveSettings({ offerSeen: true })
    onClose()
  }

  return (
    <div className="fw-offer" role="dialog" aria-modal="true" aria-label="عرض الإطلاق">
      <div className="fw-offer__box">
        <span className="fw-offer__eyebrow">عرض الإطلاق · {NUM(total)} أماكن</span>

        {claimed ? (
          <>
            <h1 className="fw-offer__t">العرض اتحصّل</h1>
            {used > 0 && (
              <p className="fw-offer__sub">
                اتحجز {NUM(used)} من {NUM(total)} أماكن لحد دلوقتي
              </p>
            )}
          </>
        ) : (
          <>
            <h1 className="fw-offer__t">سنة كاملة مجانًا</h1>
            <p className="fw-offer__sub">كل الميزات مفتوحة من أول يوم، ومفيش إعلانات.</p>
          </>
        )}

        <div className="fw-offer__count">
          {left === null ? (
            <span>بنجهّز العدد…</span>
          ) : !live ? (
            <span>العدد مش متاح دلوقتي — محتاج نت</span>
          ) : left === 0 ? (
            <span>الأماكن خلصت</span>
          ) : (
            <span>
              فاضل <b>{NUM(left)}</b> من {NUM(total)} أماكن
            </span>
          )}
        </div>

        <SpotMeter left={left} total={total} />

        <div className="fw-offer__perks">
          <span>
            <i>✓</i> كل الميزات
          </span>
          <span>
            <i>✓</i> مفيش إعلانات
          </span>
          <span>
            <i>✓</i> تفعيل فوري
          </span>
        </div>

        {live && left === 0 && !claimed ? (
          <>
            <a className="fw-offer__wa" href={WHATSAPP_URL} target="_blank" rel="noreferrer">
              كلّمنا على واتساب
            </a>
            <Btn kind="plain" className="fw-btn--block" onClick={done}>
              تمام
            </Btn>
          </>
        ) : (
          <Btn kind="primary" className="fw-btn--block" onClick={done}>
            تمام
          </Btn>
        )}

        {!live && <p className="fw-offer__hint">مفيش اتصال — العدد هيظهر أول ما النت يرجع.</p>}
      </div>
    </div>
  )
}

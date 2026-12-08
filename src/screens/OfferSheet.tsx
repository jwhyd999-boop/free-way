import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { Sheet } from '../ui'
import { SuccessCheck, haptic, useCountUp } from '../SuccessCheck'
import { TOTAL_SPOTS, WHATSAPP_URL, claimSpot, spotsLeft } from '../entitlement'

type Phase = 'idle' | 'busy' | 'done' | 'full' | 'error'

export function OfferSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const [code, setCode] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [left, setLeft] = useState<number | null>(null)
  const [spot, setSpot] = useState(0)
  const [note, setNote] = useState('')
  const counted = useCountUp(spot)

  useEffect(() => {
    if (!open) return
    setPhase('idle'); setNote('')
    spotsLeft().then(setLeft).catch(() => setLeft(null))
  }, [open])

  const claim = async () => {
    setPhase('busy')
    const r = await claimSpot(code)
    if (r.ok) {
      setSpot(r.spot); setLeft(r.left); setPhase('done')
      haptic([14, 40, 18])
      setNote(r.provisional ? L('محجوز على جهازك لحد ما السيرفر يأكد', 'Held on your device until the server confirms') : '')
    } else if (r.reason === 'full') {
      setPhase('full')
    } else {
      setPhase('error')
      setNote(r.reason === 'already' ? L('الكود ده اتحصّل قبل كده', 'That code was already claimed') : L('الكود مش صحيح', 'That code is not valid'))
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={L('عرض الإطلاق', 'Launch offer')}>
      {phase === 'done' ? (
        <div className="offer-done">
          <SuccessCheck />
          <h3>{L('العرض اتحصّل', 'Offer claimed')}</h3>
          <p className="offer-big">
            <b>{counted}</b>
            <span>{L('من', 'of')} {TOTAL_SPOTS}</span>
          </p>
          <p className="offer-note">{L(`أنت المشترك رقم ${spot} · فاضل ${left ?? 0} أماكن`, `You are member #${spot} · ${left ?? 0} spots left`)}</p>
          {note && <p className="offer-note muted">{note}</p>}
          <button className="btn primary block" onClick={onClose}>{L('تمام', 'Done')}</button>
        </div>
      ) : (
        <>
          <div className="offer-head">
            <span className="offer-pill">{left === null ? '—' : left} / {TOTAL_SPOTS}</span>
            <p>{L('أول ١٠ مشتركين: سنة كاملة مجانًا على كل حاجة.', 'First 10 members: a full year free, everything included.')}</p>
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
              <label className="authv2-field" style={{ marginBottom: 12 }}>
                <span>{L('كود الدعوة', 'Invite code')}</span>
                <input value={code} onChange={e => setCode(e.target.value)} placeholder="FW-XXXX" autoCapitalize="characters" />
              </label>
              <button className="btn primary block" disabled={phase === 'busy' || code.trim().length < 4} onClick={claim}>
                {phase === 'busy' ? L('لحظة…', 'One moment…') : L('تحصيل العرض', 'Claim the offer')}
              </button>
              {note && <p className="offer-note">{note}</p>}
            </>
          )}
        </>
      )}
    </Sheet>
  )
}

/* The launch offer, read from the server.

   A spot is taken when the account is created with a valid invite code: the
   server burns the code and counts it. The app only ever displays that number. */
import { useEffect, useState } from 'react'
import { inviteSummary, isValidCode, normaliseCode } from './cloud'

export const TOTAL_SPOTS = 10
export const WHATSAPP_NUMBER = '201282676848'
export const WHATSAPP_TEXT = 'مساء الخير كنت حابب اشترك ف الابليكيشن..'
export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_TEXT)}`

export { isValidCode, normaliseCode }

export interface SpotsState { left: number; used: number; total: number; live: boolean }

/** Remaining spots, straight from the server. `live: false` means we could not reach it. */
export async function spots(): Promise<SpotsState> {
  const s = await inviteSummary()
  if (!s) return { left: 0, used: 0, total: TOTAL_SPOTS, live: false }
  const total = s.total || TOTAL_SPOTS
  return { left: Math.min(total, Math.max(0, s.left)), used: Math.min(total, Math.max(0, s.used)), total, live: true }
}

export async function spotsLeft(): Promise<number> {
  const s = await spots()
  return s.left
}

export function useSpotsLeft(): number {
  const [left, setLeft] = useState(0)
  useEffect(() => {
    let alive = true
    spots().then(s => { if (alive) setLeft(s.left) }).catch(() => {})
    return () => { alive = false }
  }, [])
  return left
}

export function useSpots(): SpotsState {
  const [state, setState] = useState<SpotsState>({ left: 0, used: 0, total: TOTAL_SPOTS, live: false })
  useEffect(() => {
    let alive = true
    spots().then(s => { if (alive) setState(s) }).catch(() => {})
    return () => { alive = false }
  }, [])
  return state
}

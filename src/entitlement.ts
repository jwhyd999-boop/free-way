/* Launch offer: the first 10 people get a free year.
   The spot is written locally so the app works offline, and the same call goes to
   ENTITLEMENT_ENDPOINT once a server function is deployed. Until then every claim
   is reported as provisional and the UI says so. */
import Dexie, { type Table } from 'dexie'

export const TOTAL_SPOTS = 10
export const WHATSAPP_NUMBER = '201282676848'
export const WHATSAPP_TEXT = 'مساء الخير كنت حابب اشترك ف الابليكيشن..'
export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_TEXT)}`

/** Set to the deployed function URL to enforce the cap server-side. */
export const ENTITLEMENT_ENDPOINT = ''

export interface Claim { id: string; spot: number; claimedAt: string }

class ClaimDb extends Dexie {
  claims!: Table<Claim, string>
  constructor() {
    super('freeway-claims')
    this.version(1).stores({ claims: 'id, spot' })
  }
}
const db = new ClaimDb()

export type ClaimResult =
  | { ok: true; spot: number; left: number; provisional: boolean }
  | { ok: false; reason: 'bad-code' | 'full' | 'already'; spot?: number }

export const normaliseCode = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, '')

export const isValidCode = (raw: string) => {
  const code = normaliseCode(raw)
  return /^FW-[A-Z0-9]{4,8}$/.test(code) || code === 'FREEWAY2026'
}

const TAKEN_KEY = 'fw.offer.taken'

/** Spots taken so far. Kept in localStorage so the number survives restarts and never starts over at 10. */
export function spotsTaken(): number {
  try {
    const n = Number(localStorage.getItem(TAKEN_KEY) || '0')
    return Number.isFinite(n) ? Math.max(0, Math.min(TOTAL_SPOTS, Math.floor(n))) : 0
  } catch {
    return 0
  }
}

function setTaken(n: number) {
  const v = Math.max(0, Math.min(TOTAL_SPOTS, Math.floor(n)))
  try { localStorage.setItem(TAKEN_KEY, String(v)) } catch { /* private mode */ }
  return v
}

export function spotsLeftSync(): number {
  return Math.max(0, TOTAL_SPOTS - spotsTaken())
}

export async function spotsLeft(): Promise<number> {
  return spotsLeftSync()
}

export async function claimSpot(rawCode: string): Promise<ClaimResult> {
  const code = normaliseCode(rawCode || '')
  // the offer screen is the gate now, so a code is optional: with one it is validated,
  // without one the spot is still taken (first ten people in)
  if (code && !isValidCode(code)) return { ok: false, reason: 'bad-code' }
  if (code) {
    const existing = await db.claims.get(code)
    if (existing) return { ok: false, reason: 'already', spot: existing.spot }
  }

  const taken = spotsTaken()
  if (taken >= TOTAL_SPOTS) return { ok: false, reason: 'full' }

  const spot = taken + 1
  if (ENTITLEMENT_ENDPOINT) {
    try {
      const res = await fetch(ENTITLEMENT_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      const data = (await res.json()) as { ok?: boolean; spot?: number; left?: number; reason?: string }
      if (!res.ok || !data.ok) {
        return { ok: false, reason: (data.reason as 'full' | 'already') ?? 'bad-code' }
      }
      const n = setTaken(data.spot ?? spot)
      await db.claims.put({ id: code || 'local-' + n, spot: n, claimedAt: new Date().toISOString() })
      return { ok: true, spot: n, left: data.left ?? TOTAL_SPOTS - n, provisional: false }
    } catch {
      return { ok: false, reason: 'bad-code' }
    }
  }

  const n = setTaken(spot)
  await db.claims.put({ id: code || 'local-' + n, spot: n, claimedAt: new Date().toISOString() })
  return { ok: true, spot: n, left: TOTAL_SPOTS - n, provisional: true }
}

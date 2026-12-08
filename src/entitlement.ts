/* Launch offer: ten invite codes, one person each, one use each.

   The truth lives on the server (Supabase). This module is the only place that
   talks to it: the UI never sees a code list, never decides whether a code is
   valid, and never invents a spot number. While INVITE_SERVER is empty the app
   runs in preview mode on the device so it stays usable offline; every claim in
   that mode is reported as provisional. */
import Dexie, { type Table } from 'dexie'
import { useEffect, useState } from 'react'

export const TOTAL_SPOTS = 10
export const WHATSAPP_NUMBER = '201282676848'
export const WHATSAPP_TEXT = 'مساء الخير كنت حابب اشترك ف الابليكيشن..'
export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_TEXT)}`

/**
 * Supabase project that owns the codes. Fill url + anonKey when the server agent
 * sends them: `https://<project>.supabase.co` and the anon (public) key.
 * Nothing else in the app changes when they arrive.
 */
export const INVITE_SERVER = {
  url: '',
  anonKey: '',
  /** RPC: { code } -> { spot, left } or { error: 'used' | 'invalid' | 'full' } */
  claimFn: 'claim_invite',
  /** RPC: {} -> { left, total } */
  leftFn: 'spots_left',
}

export const serverReady = () => !!INVITE_SERVER.url && !!INVITE_SERVER.anonKey

export type ClaimFailure = 'invalid' | 'used' | 'full' | 'offline'

export type ClaimResult =
  | { ok: true; spot: number; left: number; provisional: boolean }
  | { ok: false; reason: ClaimFailure }

export interface Claim { id: string; spot: number; claimedAt: string }

class ClaimDb extends Dexie {
  claims!: Table<Claim, string>
  constructor() {
    super('freeway-claims')
    this.version(1).stores({ claims: 'id, spot' })
  }
}
const db = new ClaimDb()

/** FW-XXXX-XXXX, the shape the server seeds */
export const normaliseCode = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, '')
export const isValidCode = (raw: string) => /^FW-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normaliseCode(raw))

/* ---------------- preview mode (no server yet) ---------------- */

const TAKEN_KEY = 'fw.offer.taken'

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
  if (serverReady() && cachedLeft !== null) return cachedLeft
  return Math.max(0, TOTAL_SPOTS - spotsTaken())
}

/* ---------------- server ---------------- */

let cachedLeft: number | null = null

async function rpc<T>(fn: string, body: unknown): Promise<T> {
  const res = await fetch(`${INVITE_SERVER.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: INVITE_SERVER.anonKey,
      authorization: `Bearer ${INVITE_SERVER.anonKey}`,
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error('rpc-' + res.status)
  return (await res.json()) as T
}

/** Remaining spots: the server's number when it is wired, otherwise the device's. */
export async function spotsLeft(): Promise<number> {
  if (!serverReady()) return spotsLeftSync()
  try {
    const data = await rpc<{ left?: number }>(INVITE_SERVER.leftFn, {})
    const left = Math.max(0, Math.min(TOTAL_SPOTS, Number(data.left ?? TOTAL_SPOTS)))
    cachedLeft = left
    return left
  } catch {
    return spotsLeftSync()
  }
}

/** React helper for screens that show the counter. */
export function useSpotsLeft(): number {
  const [left, setLeft] = useState<number>(() => spotsLeftSync())
  useEffect(() => {
    let alive = true
    spotsLeft().then(v => { if (alive) setLeft(v) }).catch(() => {})
    return () => { alive = false }
  }, [])
  return left
}

/**
 * Take one of the ten spots with an invite code.
 * Server path: the code is burned there and only the server says whether it was
 * already used. Preview path: the device keeps the tally so the flow can be seen.
 */
export async function claimSpot(rawCode: string): Promise<ClaimResult> {
  const code = normaliseCode(rawCode || '')
  if (!code) return { ok: false, reason: 'invalid' }
  if (!isValidCode(code)) return { ok: false, reason: 'invalid' }

  if (serverReady()) {
    try {
      const data = await rpc<{ spot?: number; left?: number; error?: string }>(INVITE_SERVER.claimFn, { code })
      if (data.error === 'used') return { ok: false, reason: 'used' }
      if (data.error === 'full') return { ok: false, reason: 'full' }
      if (data.error || typeof data.spot !== 'number') return { ok: false, reason: 'invalid' }
      cachedLeft = Math.max(0, Number(data.left ?? TOTAL_SPOTS - data.spot))
      return { ok: true, spot: data.spot, left: cachedLeft, provisional: false }
    } catch {
      return { ok: false, reason: 'offline' }
    }
  }

  const existing = await db.claims.get(code)
  if (existing) return { ok: false, reason: 'used' }
  const taken = spotsTaken()
  if (taken >= TOTAL_SPOTS) return { ok: false, reason: 'full' }
  const spot = setTaken(taken + 1)
  await db.claims.put({ id: code, spot, claimedAt: new Date().toISOString() })
  return { ok: true, spot, left: TOTAL_SPOTS - spot, provisional: true }
}

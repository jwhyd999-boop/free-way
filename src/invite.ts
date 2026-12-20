/* Invite-code rules shared by every shell.
   The server owns the codes; this file only normalises what a person typed
   and decides which gate screen a server answer means. */

export const WHATSAPP_NUMBER = '201282676848'
export const WHATSAPP_DISPLAY = '+20 128 267 6848'
export const WHATSAPP_URL =
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('مساء الخير، عايز كود دعوة جديد لتطبيق FREE WAY')}`

/** "fw ab12 cd34", "FWAB12CD34" and "FW-AB12-CD34" are the same code typed three ways. */
export const normaliseCode = (raw: string): string => {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const m = /^FW([A-Z0-9]{4})([A-Z0-9]{4})$/.exec(compact)
  return m ? `FW-${m[1]}-${m[2]}` : raw.trim().toUpperCase().replace(/\s+/g, '')
}
export const isValidCode = (raw: string) => /^FW-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normaliseCode(raw))

export type ClaimGate = 'unknown' | 'checking' | 'needed' | 'ok' | 'unavailable'

/**
 * The mandatory gate, in one place:
 * - server says member            -> open, and remember it for offline opens
 * - server says not a member      -> closed, even if an old cache says otherwise
 * - server cannot be asked        -> open only for the exact account the server
 *                                    already verified on this device; anyone
 *                                    else stays at the gate (no bypass)
 */
export function decideClaimGate(input: {
  serverOk: boolean
  claimed: boolean
  cachedEmail: string | null
  email: string
}): ClaimGate {
  if (input.serverOk) return input.claimed ? 'ok' : 'needed'
  const cached = (input.cachedEmail || '').trim().toLowerCase()
  return cached && cached === input.email.trim().toLowerCase() ? 'ok' : 'unavailable'
}

/** Remaining places after a redeem, never below zero and never above the total. */
export const placesLeft = (total: number, used: number) =>
  Math.max(0, Math.min(total, total - Math.max(0, used)))

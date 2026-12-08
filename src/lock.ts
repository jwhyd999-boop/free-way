/* App lock: the PIN never leaves the device, and only its hash is stored. */

const enc = new TextEncoder()

export async function hashPin(pin: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode('freeway:' + pin))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export const validPin = (pin: string) => /^\d{4,6}$/.test(pin)

export async function pinMatches(pin: string, hash?: string): Promise<boolean> {
  if (!hash) return false
  return (await hashPin(pin)) === hash
}

/** how long the app can sit in the background before it asks again */
export const RELOCK_MS = 60_000

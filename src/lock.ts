/* ============================================================
   FREE WAY — app lock
   The PIN never leaves the device, and only a derived hash is
   stored.

   Two formats are understood:
     pbkdf2$<iterations>$<salt>$<hash>   current
     <hex sha-256>                       the first version

   The old format is a single SHA-256 of a 4-6 digit PIN, which is
   brute-forced in seconds by anyone holding the device. A PIN that
   still matches the old way is upgraded in place the next time it is
   entered correctly, so nobody is locked out by the change.
   ============================================================ */

const enc = new TextEncoder()
const ITERATIONS = 100_000

const hex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')

const randomSalt = (): string => {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')
}

const legacyHash = async (pin: string): Promise<string> =>
  hex(await crypto.subtle.digest('SHA-256', enc.encode('freeway:' + pin)))

export async function hashPin(pin: string, salt = randomSalt(), iterations = ITERATIONS): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations, hash: 'SHA-256' },
    key,
    256
  )
  return `pbkdf2$${iterations}$${salt}$${hex(bits)}`
}

export const validPin = (pin: string): boolean => /^\d{4,6}$/.test(pin)

/** Constant-time-ish compare: same length, no early exit on the first mismatch. */
const safeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export interface PinCheck {
  ok: boolean
  /** set when the stored hash was the old format and has just been upgraded */
  upgraded?: string
}

export async function checkPin(pin: string, stored?: string): Promise<PinCheck> {
  if (!stored) return { ok: false }

  if (stored.startsWith('pbkdf2$')) {
    const [, iter, salt, hash] = stored.split('$')
    const iterations = Number(iter)
    // a malformed or hostile stored value must fail closed, never throw
    // (a throw here would leave the lock screen busy forever) and never
    // ask PBKDF2 for an absurd amount of work
    if (!salt || !hash || !Number.isInteger(iterations) || iterations < 1 || iterations > 2_000_000) {
      return { ok: false }
    }
    try {
      const candidate = await hashPin(pin, salt, iterations)
      return { ok: safeEqual(candidate, stored), upgraded: undefined }
    } catch {
      return { ok: false }
    }
  }

  // the first version: a bare SHA-256 of "freeway:" + pin
  const legacy = await legacyHash(pin)
  if (!safeEqual(legacy, stored)) return { ok: false }
  return { ok: true, upgraded: await hashPin(pin) }
}

/** Kept for callers that only want a yes/no. */
export async function pinMatches(pin: string, hash?: string): Promise<boolean> {
  return (await checkPin(pin, hash)).ok
}

/** how long the app can sit in the background before it asks again */
export const RELOCK_MS = 60_000

/* ---------- attempt throttling ---------- */

const T_KEY = 'fw.lock.fails'
const T_AT = 'fw.lock.last'

const readNum = (key: string): number => {
  try {
    return Number(localStorage.getItem(key) ?? 0) || 0
  } catch {
    return 0
  }
}
const writeNum = (key: string, value: number) => {
  try {
    localStorage.setItem(key, String(value))
  } catch { /* storage unavailable: throttling is best-effort, the PIN still checks */ }
}

export function failedAttempts(): number {
  return Math.max(0, Math.floor(readNum(T_KEY)))
}

/** Every wrong PIN waits longer: 0, 2, 4, 8, 15, 30, 60 seconds, then a minute each. */
export function lockoutMs(fails: number): number {
  const steps = [0, 2_000, 4_000, 8_000, 15_000, 30_000, 60_000]
  return steps[Math.min(Math.max(fails, 0), steps.length - 1)]
}

export function msUntilNextTry(now = Date.now()): number {
  const fails = failedAttempts()
  if (fails === 0) return 0
  const last = readNum(T_AT)
  // cap the wait at the step itself: a clock that jumped backwards must not
  // lock the owner out for longer than the step they earned
  return Math.min(lockoutMs(fails), Math.max(0, last + lockoutMs(fails) - now))
}

export function noteFailure(): number {
  const fails = failedAttempts() + 1
  writeNum(T_KEY, fails)
  writeNum(T_AT, Date.now())
  return fails
}

export function noteSuccess(): void {
  try {
    localStorage.removeItem(T_KEY)
    localStorage.removeItem(T_AT)
  } catch { /* ignore */ }
}

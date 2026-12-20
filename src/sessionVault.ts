/* Surviving an uninstall.

   App data is deleted when the app is uninstalled. Two things survive: the Android
   Auto Backup (see res/xml/backup_rules.xml) and Google Play services' Block Store.
   The native side keeps one small blob in Block Store; this module writes it after a
   sign-in and reads it back on a cold start where the local session is gone.

   Only a reference is stored, never a password: the account id, the email, the local
   profile record and the Supabase refresh token. The token is exchanged for a fresh
   session, so a revoked or expired token simply lands on the sign-in screen. */
import { authDb, useAuth, type User } from './auth'
import { cloud } from './cloud'

const SESSION_KEY = 'freeway.auth.session'
const CLOUD_KEY = 'fw.cloud.session'
const RESTORE_TIMEOUT_MS = 4000

interface Blob {
  v: number
  user?: User
  refresh?: string
}

type Native = {
  saveSession?: (json: string) => void
  restoreSession?: () => void
}

const native = (): Native | undefined => (window as unknown as { FreeWayNative?: Native }).FreeWayNative

/** The Supabase refresh token, read out of what supabase-js persisted. */
function refreshToken(): string {
  try {
    const raw = localStorage.getItem(CLOUD_KEY)
    if (!raw) return ''
    const parsed = JSON.parse(raw) as { refresh_token?: string; currentSession?: { refresh_token?: string } }
    return parsed.refresh_token || parsed.currentSession?.refresh_token || ''
  } catch { return '' }
}

/** Called after every successful sign-in. Best effort: no bridge, no-op. */
export function persistSession() {
  const n = native()
  if (!n?.saveSession) return
  const user = useAuth.getState().user
  if (!user) return
  try {
    const blob: Blob = { v: 1, user, refresh: refreshToken() }
    n.saveSession(JSON.stringify(blob))
  } catch { /* never let this break a sign-in */ }
}

/**
 * Wires the native restore and, when this cold start has no local session, asks
 * Block Store for one. Resolves when the answer is in (or after a short timeout),
 * so the app never waits on it for long.
 */
export function installSessionRestore(): Promise<void> {
  return new Promise(resolve => {
    let settled = false
    const finish = () => { if (!settled) { settled = true; resolve() } }

    ;(window as unknown as { __fwSessionRestored?: (json: string) => void }).__fwSessionRestored = async (json: string) => {
      try {
        if (json) {
          const blob = JSON.parse(json) as Blob
          if (blob.user?.id) {
            await authDb.users.put(blob.user)
            localStorage.setItem(SESSION_KEY, blob.user.id)
          }
          if (blob.refresh) {
            // a fresh session from the stored token; if it fails we keep the local
            // account and the app asks for the password as usual
            try { await cloud.auth.refreshSession({ refresh_token: blob.refresh }) } catch { /* ignore */ }
          }
          await useAuth.getState().init()
        }
      } catch { /* ignore a malformed blob */ }
      finish()
    }

    const n = native()
    if (localStorage.getItem(SESSION_KEY) || !n?.restoreSession) { finish(); return }
    try { n.restoreSession() } catch { finish() }
    setTimeout(finish, RESTORE_TIMEOUT_MS)
  })
}

/** Sign-out forgets the stored blob too, or the next cold start would restore it. */
export function clearSession() {
  const n = native()
  try {
    n?.saveSession?.(JSON.stringify({ v: 1 }))
  } catch { /* best effort */ }
}

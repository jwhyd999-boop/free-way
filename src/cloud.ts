/* The only place that talks to the server.

   Supabase owns identity and the invite codes; the app keeps an IndexedDB copy so
   it still works offline. Nothing else in the code base creates a client or knows
   a table name. */
import { createClient } from '@supabase/supabase-js'
import { isValidCode, normaliseCode } from './invite'

export { isValidCode, normaliseCode }

export const SUPABASE_URL = 'https://cmebnrzqdfkqvolnpyvu.supabase.co'
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNtZWJucnpxZGZrcXZvbG5weXZ1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NTM1OTQsImV4cCI6MjExMjMyOTU5NH0.qvcqFRSuMkdTWOt_S2s7pNHvhpF26anxbaa9l2sxpXI'

export const cloud = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'fw.cloud.session',
    flowType: 'pkce',
  },
})

/* Where a reset link lands. It has to be a real page a phone browser can open, not the
   app's own origin: a Capacitor app serves itself from localhost, and a link pointing
   there dies on every device. This page asks for the new password and saves it. */
export const RESET_URL = 'https://jwhyd999-boop.github.io/free-way/reset.html'

export interface InviteCheck { valid: boolean; status: string; message?: string; spot?: number; left?: number }
export interface InviteSummary { left: number; used: number; total: number }

/* ---- the invite gate -------------------------------------------------------
   A code is required before the app opens, for a new account and for an
   existing one. The server owns both answers; the client only reports them.
   Function names live here so a rename is a one-line change. */
const RPC_CLAIM_STATUS = 'my_invite_status'
const RPC_REDEEM = 'redeem_invite_code'

export interface ClaimState { ok: boolean; claimed: boolean; code?: string }

/** Has this account redeemed a code? `ok: false` means we could not ask. */
export async function claimStatus(): Promise<ClaimState> {
  const { data, error } = await cloud.rpc(RPC_CLAIM_STATUS)
  if (error || data == null) return { ok: false, claimed: false }
  const d = data as { ok?: boolean; redeemed?: boolean; code?: string } | boolean
  if (typeof d === 'boolean') return { ok: true, claimed: d }
  if (d.ok === false) return { ok: false, claimed: false }
  return { ok: true, claimed: !!d.redeemed, code: d.code }
}

/** Redeem a code for the signed-in account. The server decides, never the client. */
export async function redeemInvite(code: string): Promise<InviteCheck> {
  if (!isValidCode(code)) return { valid: false, status: 'invalid' }
  const { data, error } = await cloud.rpc(RPC_REDEEM, { p_code: normaliseCode(code) })
  if (error) return { valid: false, status: /not found|does not exist/i.test(error.message) ? 'no-rpc' : 'error', message: error.message }
  const d = data as { ok?: boolean; error?: string; spot?: number; left?: number; code?: string } | null
  if (!d || d.ok === false) return { valid: false, status: d?.error || 'invalid' }
  return { valid: true, status: 'ok', spot: d.spot, left: d.left }
}

/** Is this code real and unused? The server answers; the client never decides. */
export async function checkInvite(code: string): Promise<InviteCheck> {
  if (!isValidCode(code)) return { valid: false, status: 'invalid' }
  const { data, error } = await cloud.rpc('check_invite_code', { p_code: normaliseCode(code) })
  if (error) {
    // A missing RPC is not "offline": treating it as offline let signup walk
    // blind into the trigger and die with a bare database error.
    const missing = /not found|does not exist|schema cache/i.test(error.message) || error.code === 'PGRST202'
    return { valid: false, status: missing ? 'no-rpc' : 'offline', message: error.message }
  }
  const d = (data ?? {}) as Partial<InviteCheck>
  return { valid: d.valid === true, status: typeof d.status === 'string' ? d.status : d.valid ? 'ok' : 'invalid', spot: d.spot, left: d.left }
}

/** Remaining spots, straight from the server. */
export async function inviteSummary(): Promise<InviteSummary | null> {
  const { data, error } = await cloud.rpc('invite_codes_summary')
  if (error || !data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : null)
  const left = num(d.left)
  const used = num(d.used)
  const total = num(d.total)
  if (left === null || used === null || !total) return null
  // never report more left or used than there are places
  return { left: Math.min(left, total), used: Math.min(used, total), total }
}

export interface CloudResult { ok: boolean; error?: string; email?: string; needsConfirm?: boolean }

/** Create the account. The code is checked first, then burned by the server trigger. */
export async function signUpWithInvite(opts: { email: string; password: string; code: string; name?: string }): Promise<CloudResult> {
  const code = normaliseCode(opts.code)
  if (!code) return { ok: false, error: 'invite-required' }
  // The server checks the code inside signUp and burns it there, so the code travels in the
  // user metadata and nothing here reserves it first. This first call only makes a bad code
  // fail with a plain message instead of a round trip.
  const pre = await checkInvite(code)
  if (!pre.valid) {
    if (pre.status === 'offline' || pre.status === 'no-rpc') return { ok: false, error: 'invite-check-unavailable' }
    return { ok: false, error: inviteError(pre.status) }
  }
  const { data, error } = await cloud.auth.signUp({
    email: opts.email.trim(),
    password: opts.password,
    options: {
      data: { invite_code: code, name: opts.name || '' },
      emailRedirectTo: location.origin,
    },
  })
  if (error) {
    const raw = error.message || ''
    // GoTrue turns the invite trigger's raise into a bare 500, so the reason has to be asked
    // for again; a code that is still valid means the signup itself failed.
    if (/database error|invite/i.test(raw)) {
      const post = await checkInvite(code)
      if (!post.valid && post.status !== 'offline' && post.status !== 'no-rpc') {
        return { ok: false, error: inviteError(post.status) }
      }
      return { ok: false, error: 'invite-check-unavailable' }
    }
    if (/already|registered|exists/i.test(raw)) return { ok: false, error: 'email-taken' }
    if (/network|fetch/i.test(raw)) return { ok: false, error: 'offline' }
    return { ok: false, error: raw }
  }
  // With email confirmation on, Supabase answers an already-registered
  // address with an obfuscated user and no identities. That is not a new
  // account, no code was burned, and the person should sign in instead.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { ok: false, error: 'email-taken' }
  }
  const needsConfirm = !data.session
  return { ok: true, email: opts.email.trim(), needsConfirm }
}

const inviteError = (status: string) => (/used/i.test(status) ? 'invite-used' : 'invite-bad')

/** Re-send the confirmation mail for an account that has not confirmed yet. */
export async function resendConfirmation(email: string): Promise<CloudResult> {
  const { error } = await cloud.auth.resend({ type: 'signup', email: email.trim() })
  if (error) return { ok: false, error: /rate|limit|too many/i.test(error.message) ? 'mail-limit' : 'mail-failed' }
  return { ok: true }
}

export async function signInCloud(email: string, password: string): Promise<CloudResult> {
  const { data, error } = await cloud.auth.signInWithPassword({ email: email.trim(), password })
  if (error) {
    const m = error.message || ''
    const msg = /invalid login|invalid credentials/i.test(m) ? 'invalid-credentials'
      : /email not confirmed/i.test(m) ? 'email-not-confirmed'
        : /rate|too many|limit/i.test(m) ? 'mail-limit'
          : /network|fetch/i.test(m) ? 'offline'
            : m
    return { ok: false, error: msg }
  }
  return { ok: true, email: data.user?.email }
}

export async function signOutCloud() {
  await cloud.auth.signOut().catch(() => {})
}

export async function changePasswordCloud(next: string): Promise<CloudResult> {
  const { error } = await cloud.auth.updateUser({ password: next })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function requestPasswordReset(email: string): Promise<CloudResult> {
  const { error } = await cloud.auth.resetPasswordForEmail(email.trim(), { redirectTo: RESET_URL })
  if (error) return { ok: false, error: error.message }
  return { ok: true }
}

export async function cloudSession() {
  const { data } = await cloud.auth.getSession()
  return data.session
}

export const cloudReady = () => typeof navigator === 'undefined' ? false : navigator.onLine

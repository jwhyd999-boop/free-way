import { setGoogleError, clearGoogleError } from './googleDebug'
import Dexie, { type Table } from 'dexie'
import { create } from 'zustand'
import { signUpWithInvite, signInCloud, signOutCloud, changePasswordCloud, requestPasswordReset, claimStatus, redeemInvite } from './cloud'
import { pullAll } from './sync'
import { clearSession, persistSession } from './sessionVault'
import { wipeLocalData } from './data/wipe'

import { decideClaimGate, type ClaimGate } from './invite'

export type { ClaimGate }

/**
 * What the auth store needs from the shell it runs in.
 *
 * The old app keeps user data in one zustand store, so after a pull it has to be
 * told to reload, and the claim flow writes a settings flag through that store.
 * The rebuilt shell reads Dexie live, so both are different there. This one
 * injection point keeps a single copy of the auth logic for both shells: the
 * default below is the old store, and the new tree overrides it once at boot.
 */
export interface AuthHost {
  /** re-read the user's data after a pull */
  reload: () => Promise<void>
  /** persist a settings flag the claim flow owns */
  saveSettings: (patch: { offerClaimed: boolean }) => Promise<void>
}

let host: AuthHost = {
  reload: async () => {
    const { useApp } = await import('./store')
    await useApp.getState().load()
  },
  saveSettings: async patch => {
    const { useApp } = await import('./store')
    await useApp.getState().saveSettings(patch)
  }
}

export const setAuthHost = (next: AuthHost) => {
  host = next
}

export interface Profile {
  name: string
  age: number | null
  job: string
  hobbies: string[]
  onboarded: boolean
  /** the name Google sent, kept so a typed name can override it */
  googleName?: string
  /** how the name is written in Arabic, editable from the account screen */
  nameAr?: string
}

export interface User {
  id: string
  email: string
  salt: string
  hash: string
  profile: Profile
  createdAt: string
  updatedAt: string
}

class AuthDB extends Dexie {
  users!: Table<User, string>
  constructor() {
    super('freeway-auth')
    this.version(1).stores({ users: 'id,&email' })
  }
}
export const authDb = new AuthDB()

const SESSION_KEY = 'freeway.auth.session'
const MAIL_KEY = 'freeway.mail.config'
/** whose rows the device copy holds, so another account never inherits them */
const OWNER_KEY = 'fw.data.owner'
/** email the server already verified as an invite member on this device */
const VERIFIED_KEY = 'fw.invite.verified'
/** one-time: a session that predates the mandatory gate keeps its access */
const GATE_SEEN_KEY = 'fw.invite.gate.v2'

/**
 * Before an account takes over this device: if the rows here belong to a
 * different account, they go. Keeping them would show the previous user's
 * data to the new one and push it up under their name.
 */
async function claimDeviceFor(email: string): Promise<void> {
  const owner = localStorage.getItem(OWNER_KEY)
  if (owner && owner !== email) await wipeLocalData()
  localStorage.setItem(OWNER_KEY, email)
}

/** First word of a full name, for greetings: "Mina Moneer" -> "Mina". */
export const firstName = (full?: string) => (full || '').trim().split(/\s+/)[0] || ''

/** Latin spellings we know how to write in Arabic. */
const AR_NAMES: Record<string, string> = {
  mina: 'مينا', monir: 'منير', moneer: 'منير', mohamed: 'محمد', mohammed: 'محمد', ahmed: 'أحمد',
  mahmoud: 'محمود', mostafa: 'مصطفى', omar: 'عمر', ali: 'علي', hassan: 'حسن', youssef: 'يوسف',
  mariam: 'مريم', maryam: 'مريم', sara: 'سارة', nour: 'نور', salma: 'سلمى', hana: 'هنا'
}

/**
 * The name to greet with. Arabic UI always shows Arabic script: a stored Arabic
 * name wins, otherwise a known Latin spelling is written in Arabic.
 */
export function displayName(full: string | undefined, lang: 'ar' | 'en', nameAr?: string) {
  const first = firstName(full)
  if (lang !== 'ar') return first
  if (nameAr && nameAr.trim()) return nameAr.trim()
  if (!first) return ''
  if (!/^[A-Za-z]/.test(first)) return first
  return AR_NAMES[first.toLowerCase()] || first
}

/** the Arabic form to store for a Latin name, when we know one */
export const arabicNameFor = (full?: string) => {
  const first = firstName(full)
  return /^[A-Za-z]/.test(first) ? (AR_NAMES[first.toLowerCase()] || '') : first
}

export const emptyProfile: Profile = { name: '', age: null, job: '', hobbies: [], onboarded: false }

const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

/** Google OAuth client id; sign-in with Google switches on once this is set. */
export const GOOGLE_CLIENT_ID = '64423646122-03h2ak9ea5dhe0617qjm2ps23bitjm6k.apps.googleusercontent.com'

const GIS_SRC = 'https://accounts.google.com/gsi/client'

function loadGis(): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = window as unknown as { google?: { accounts?: unknown } }
    if (w.google?.accounts) return resolve()
    const el = document.createElement('script')
    el.src = GIS_SRC
    el.async = true
    el.defer = true
    el.onload = () => resolve()
    el.onerror = () => reject(new Error('gis-load'))
    document.head.appendChild(el)
  })
}

/** Opens Google's own account chooser and returns the signed-in address. */
export async function googleAccount(): Promise<{ ok: boolean; email?: string; name?: string; error?: string }> {
  // inside the app WebView Google blocks its own sign-in page, so the native
  // account picker (Credential Manager) answers instead
  if ((window as any).FreeWayNative?.signInWithGoogle) return nativeGoogleAccount()
  if (!GOOGLE_CLIENT_ID) return { ok: false, error: 'no-client' }
  try { await loadGis() } catch { return { ok: false, error: 'network' } }
  const g = (window as unknown as { google?: any }).google
  return new Promise(resolve => {
    try {
      const client = g.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'openid email profile',
        callback: async (resp: { error?: string; access_token?: string }) => {
          if (resp.error || !resp.access_token) return resolve({ ok: false, error: resp.error || 'no-token' })
          try {
            const r = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
              headers: { Authorization: `Bearer ${resp.access_token}` }
            })
            const me = (await r.json()) as { email?: string; given_name?: string; name?: string }
            if (!me.email) return resolve({ ok: false, error: 'no-email' })
            resolve({ ok: true, email: me.email, name: firstName(me.given_name || me.name || '') })
          } catch { resolve({ ok: false, error: 'network' }) }
        }
      })
      client.requestAccessToken()
    } catch { resolve({ ok: false, error: 'gis' }) }
  })
}

function nativeGoogleAccount(): Promise<{ ok: boolean; email?: string; name?: string; error?: string }> {
  const w = window as any
  return new Promise(resolve => {
    let done = false
    let timer: number | undefined
    const finish = (r: { ok: boolean; email?: string; name?: string; error?: string }) => {
      if (done) return
      done = true
      if (r.ok) clearGoogleError()
      else setGoogleError(r.error || 'unknown')
      if (timer) clearTimeout(timer)
      delete w.__fwGoogle
      delete w.__fwGoogleError
      resolve(r)
    }
    w.__fwGoogle = (payload: string) => {
      const parts = String(payload || '').split('|')
      const email = (parts[0] || '').trim()
      const full = (parts[1] || '').trim()
      setGoogleError('step: native returned ' + email + ' / ' + full)
      finish(email ? { ok: true, email, name: firstName(full) } : { ok: false, error: 'no-email' })
    }
    w.__fwGoogleError = (msg: string) => finish({ ok: false, error: String(msg || 'google') })
    timer = window.setTimeout(() => finish({ ok: false, error: 'timeout' }), 120000)
    setGoogleError('step: bridge call')
    try { w.FreeWayNative.signInWithGoogle() } catch (e) { finish({ ok: false, error: 'bridge: ' + String(e) }) }
  })
}

export const isGmail = (email: string) => /^[a-z0-9._%+-]+@gmail\.com$/i.test(email.trim())
export const looksLikeEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

export function passwordStrength(pw: string) {
  let s = 0
  if (pw.length >= 8) s++
  if (pw.length >= 12) s++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++
  if (/[0-9]/.test(pw)) s++
  if (/[^A-Za-z0-9]/.test(pw)) s++
  return Math.min(s, 4)
}

export function newPassword() {
  const words = ['way', 'flow', 'calm', 'gold', 'focus', 'swift', 'clear', 'bright']
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  const w = words[bytes[0] % words.length]
  const tail = [...bytes.slice(1, 5)].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 6)
  const digits = 1000 + ((bytes[5] << 8) + bytes[6]) % 9000
  return `${w}-${tail}-${digits}`
}

export interface MailConfig { endpoint: string; key: string; from: string }

export const getMailConfig = (): MailConfig | null => {
  try {
    const raw = localStorage.getItem(MAIL_KEY)
    if (!raw) return null
    const cfg = JSON.parse(raw) as MailConfig
    return cfg.endpoint ? cfg : null
  } catch { return null }
}

export const setMailConfig = (cfg: MailConfig | null) => {
  if (cfg) localStorage.setItem(MAIL_KEY, JSON.stringify(cfg))
  else localStorage.removeItem(MAIL_KEY)
}

/** Posts the reset mail to the configured sender. Returns a reason when it could not be delivered. */
export async function deliverMail(to: string, subject: string, text: string): Promise<{ ok: boolean; reason?: string }> {
  const cfg = getMailConfig()
  if (!cfg) return { ok: false, reason: 'no-sender' }
  try {
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(cfg.key ? { Authorization: `Bearer ${cfg.key}` } : {}) },
      body: JSON.stringify({ to, from: cfg.from || 'FREE WAY <onboarding@resend.dev>', subject, text })
    })
    if (!res.ok) return { ok: false, reason: `http-${res.status}` }
    return { ok: true }
  } catch {
    return { ok: false, reason: 'network' }
  }
}

interface AuthState {
  user: User | null
  ready: boolean
  init: () => Promise<void>
  signUp: (email: string, password: string, code: string) => Promise<{ ok: boolean; error?: string; needsConfirm?: boolean }>
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>
  /** 'needed' blocks the whole app until the account redeems a code */
  claimGate: ClaimGate
  checkClaim: () => Promise<void>
  redeemClaim: (code: string) => Promise<{ ok: boolean; error?: string }>
  signOut: () => void
  saveProfile: (patch: Partial<Profile>) => Promise<void>
  changePassword: (current: string, next: string) => Promise<{ ok: boolean; error?: string }>
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string; password?: string; delivered?: boolean; mailReason?: string }>
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  ready: false,

  init: async () => {
    const id = localStorage.getItem(SESSION_KEY)
    if (!id) { localStorage.setItem(GATE_SEEN_KEY, '1'); set({ ready: true, user: null, claimGate: 'unknown' }); return }
    const u = await authDb.users.get(id).catch(() => undefined)
    if (u && !localStorage.getItem(GATE_SEEN_KEY)) {
      // already signed in before the mandatory gate shipped: keep access.
      // A fresh install has no such session, so this cannot be used to skip
      // a code; the server still re-verifies whenever it can be reached.
      localStorage.setItem(VERIFIED_KEY, u.email)
    }
    localStorage.setItem(GATE_SEEN_KEY, '1')
    set({ ready: true, user: u ?? null, claimGate: 'unknown' })
    if (!u) localStorage.removeItem(SESSION_KEY)
  },

  signUp: async (email, password, code) => {
    const mail = email.trim().toLowerCase()
    if (!isGmail(mail)) return { ok: false, error: 'gmail-only' }
    if (password.length < 8) return { ok: false, error: 'short-password' }
    if (!code || !code.trim()) return { ok: false, error: 'محتاج كود دعوة' }
    // the server decides whether the code is real and unused, then burns it
    const r = await signUpWithInvite({ email: mail, password, code, name: mail.split('@')[0] })
    if (!r.ok) return { ok: false, error: r.error }
    if (r.needsConfirm) {
      // The code is burned and membership is recorded server-side, but there
      // is no session until the email is confirmed. Creating a local session
      // here is what made people "signed in" yet rejected everywhere else.
      return { ok: true, needsConfirm: true }
    }
    await claimDeviceFor(mail)
    const exists = await authDb.users.where('email').equals(mail).first()
    const user: User = exists ?? {
      id: 'usr-' + rid(), email: mail, salt: '', hash: '',
      profile: { ...emptyProfile, name: mail.split('@')[0], nameAr: arabicNameFor(mail.split('@')[0]) },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    }
    await authDb.users.put(user)
    localStorage.setItem(SESSION_KEY, user.id)
    localStorage.setItem(VERIFIED_KEY, mail)
    set({ user, claimGate: 'ok' })
    persistSession()
    return { ok: true, needsConfirm: false }
  },

  signIn: async (email, password) => {
    const mail = email.trim().toLowerCase()
    // identity lives on the server; the local record only carries the profile
    const r = await signInCloud(mail, password)
    if (!r.ok) return { ok: false, error: r.error }
    await claimDeviceFor(mail)
    const existing = await authDb.users.where('email').equals(mail).first()
    const u: User = existing ?? {
      id: 'usr-' + rid(), email: mail, salt: '', hash: '',
      profile: { ...emptyProfile, name: mail.split('@')[0], nameAr: arabicNameFor(mail.split('@')[0]) },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    }
    if (!existing) await authDb.users.put(u)
    localStorage.setItem(SESSION_KEY, u.id)
    set({ user: u, claimGate: 'checking' })
    persistSession()
    await get().checkClaim()
    // only a verified member pulls data; a gated account sees the gate only
    if (get().claimGate === 'ok') {
      const pulled = await pullAll()
      if (pulled.ok) await host.reload()
    }
    return { ok: true }
  },

  claimGate: 'unknown',
  /** Ask the server whether this account has redeemed a code. If the server
      cannot answer (offline, or the RPC is not deployed yet) the gate stays
      open: a broken call must never lock a real user out of their app. */
  checkClaim: async () => {
    const u = get().user
    if (!u) { set({ claimGate: 'unknown' }); return }
    if (get().claimGate !== 'ok') set({ claimGate: 'checking' })
    const s = await claimStatus()
    const gate = decideClaimGate({
      serverOk: s.ok,
      claimed: s.claimed,
      cachedEmail: localStorage.getItem(VERIFIED_KEY),
      email: u.email
    })
    if (s.ok && s.claimed) localStorage.setItem(VERIFIED_KEY, u.email)
    if (s.ok && !s.claimed && localStorage.getItem(VERIFIED_KEY) === u.email) {
      localStorage.removeItem(VERIFIED_KEY)
    }
    set({ claimGate: gate })
  },
  redeemClaim: async (code: string) => {
    const r = await redeemInvite(code)
    if (!r.valid) return { ok: false, error: r.status === 'used' ? 'invite-used' : r.status === 'no-rpc' ? 'no-rpc' : 'invite-bad' }
    // a redeemed code is exactly the "offer claimed" state the offer screen reports
    await host.saveSettings({ offerClaimed: true })
    const u = get().user
    if (u) localStorage.setItem(VERIFIED_KEY, u.email)
    set({ claimGate: 'ok' })
    return { ok: true }
  },

  signInWithGoogle: async () => {
    const r = await googleAccount()
    if (!r.ok || !r.email) return { ok: false, error: r.error ?? 'google' }
    const mail = r.email.trim().toLowerCase()
    if (!isGmail(mail)) return { ok: false, error: 'gmail-only' }
    await claimDeviceFor(mail)
    const existing = await authDb.users.where('email').equals(mail).first()
    const gName = (r.name || '').trim()
    if (existing) {
      // a typed name always wins; Google only fills a blank or the email placeholder
      const placeholder = !existing.profile.name || existing.profile.name === mail.split('@')[0]
      const next: User = {
        ...existing,
        profile: {
          ...existing.profile,
          name: gName && placeholder ? gName : existing.profile.name,
          googleName: gName || existing.profile.googleName
        },
        updatedAt: new Date().toISOString()
      }
      if (next.profile.name !== existing.profile.name || next.profile.googleName !== existing.profile.googleName) {
        await authDb.users.put(next)
      }
      localStorage.setItem(SESSION_KEY, next.id)
      set({ user: next, claimGate: 'unknown' })
      persistSession()
      return { ok: true }
    }
    // Google here is a local identity with no server session, so it cannot
    // redeem a code. A brand-new Google account must not become a side door
    // around the invite gate; existing local accounts keep their access.
    return { ok: false, error: 'invite-required' }
  },

  signOut: () => {
    localStorage.removeItem(SESSION_KEY)
    set({ user: null, claimGate: 'unknown' })
    // the server session and the uninstall-surviving blob go too: leaving
    // them meant the outbox kept pushing as the signed-out account and the
    // next cold start quietly restored it
    clearSession()
    void signOutCloud()
  },

  saveProfile: async patch => {
    const u = get().user
    if (!u) return
    const next: User = { ...u, profile: { ...u.profile, ...patch }, updatedAt: new Date().toISOString() }
    await authDb.users.put(next)
    set({ user: next })
    persistSession()
  },

  changePassword: async (current, next) => {
    const u = get().user
    if (!u) return { ok: false, error: 'no-account' }
    if (next.length < 8) return { ok: false, error: 'short-password' }
    if (current === next) return { ok: false, error: 'same-password' }
    // an unlocked phone is not proof of ownership: the current password is
    if (!current) return { ok: false, error: 'current-required' }
    const verify = await signInCloud(u.email, current)
    if (!verify.ok) return { ok: false, error: 'current-wrong' }
    const r = await changePasswordCloud(next)
    if (!r.ok) return { ok: false, error: r.error }
    set({ user: { ...u, updatedAt: new Date().toISOString() } })
    return { ok: true }
  },

  resetPassword: async email => {
    const mail = email.trim().toLowerCase()
    if (!looksLikeEmail(mail)) return { ok: false, error: 'bad-email' }
    /* The server mails a real reset link to the person's own inbox, and the link opens
       a page where they choose a new password. The app never invents a password: a
       password made up here would be unknown to the server and would lock the account
       out of every other device, which is exactly the data loss this must not cause. */
    const r = await requestPasswordReset(mail)
    if (!r.ok) return { ok: false, error: /rate|limit|too many/i.test(r.error || '') ? 'mail-limit' : 'mail-failed' }
    return { ok: true, delivered: true }
  }
}))

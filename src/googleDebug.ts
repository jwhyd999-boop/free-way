// last native Google sign-in failure, so the diagnostics screen can show the
// real code and message instead of swallowing it
let last = ''
let at = ''

export function setGoogleError(message: string) {
  last = String(message || '').slice(0, 400)
  at = new Date().toISOString()
}

export function clearGoogleError() {
  last = ''
  at = ''
}

export function getGoogleError() {
  return { message: last, at }
}

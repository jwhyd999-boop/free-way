/* Ported into FREE WAY from Super Productivity (MIT License).
   Upstream: https://github.com/johannesjo/super-productivity
   The upstream originals live in src/app/util/; the small helpers below are
   re-implemented here because this port vendors only the feature folders.
   See THIRD_PARTY_NOTICES.md. */

export const MS_PER_DAY = 24 * 60 * 60 * 1000

const pad = (n: number): string => String(n).padStart(2, '0')

/** Local `YYYY-MM-DD` for a timestamp or Date. */
export const getDbDateStr = (input: number | Date = Date.now()): string => {
  const d = typeof input === 'number' ? new Date(input) : input
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const isDBDateStr = (v?: string | null): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

export const isValidDBDateStr = isDBDateStr

/** Local midnight of a `YYYY-MM-DD` string. */
export const dateStrToUtcDate = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setHours(0, 0, 0, 0)
  return dt
}

/** The logical day a timestamp belongs to, shifted by the start-of-day offset. */
export const getDbDateStrWithOffset = (ts: number, offsetMs: number): string =>
  getDbDateStr(ts + offsetMs)

export const isValidSplitTime = (v?: string | null): boolean =>
  typeof v === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v)

/** Milliseconds for a `HH:mm` clock string on the given day. */
export const getDateTimeFromClockString = (clock: string, date: Date | number): number => {
  if (!isValidSplitTime(clock)) throw new Error('Invalid clock string')
  const [h, m] = clock.split(':').map(Number)
  const base = new Date(typeof date === 'number' ? date : date.getTime())
  base.setHours(h, m, 0, 0)
  return base.getTime()
}

export const formatClock = (ms: number, lang: 'ar' | 'en'): string =>
  new Date(ms).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: 'numeric', minute: '2-digit' })

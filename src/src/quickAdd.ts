/* Quick capture: one line of Egyptian Arabic (or English) becomes a task with a
   due time and an estimate. The day and duration words follow the same shape the
   ported Super Productivity short-syntax parser uses (day word, then clock, then
   the rest is the title). */

const AR_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
}

export const normaliseDigits = (s: string): string =>
  s.replace(/[٠-٩]/g, d => AR_DIGITS[d] ?? d)

const DAY_WORDS: { re: RegExp; offset: number }[] = [
  { re: /(بعد\s+بكرة|بعد\s+بكره)/, offset: 2 },
  { re: /(بكرة|بكره|غدا|غداً|غدًا|tomorrow)/i, offset: 1 },
  { re: /(النهاردة|النهارده|اليوم|today)/i, offset: 0 },
  { re: /(امبارح|أمس|yesterday)/i, offset: -1 },
]

const PART_OF_DAY: { re: RegExp; hour: number }[] = [
  { re: /(الصبح|صبح|الفجر|morning)/i, hour: 9 },
  { re: /(الضهر|الظهر|noon)/i, hour: 13 },
  { re: /(العصر|عصر|afternoon)/i, hour: 16 },
  { re: /(بالليل|الليل|المسا|مساء|evening|tonight)/i, hour: 20 },
]

const DURATION = /(?:لمدة|مدة|for)?\s*(\d{1,3})\s*(دقيقة|دقايق|دقائق|min|mins|minutes|ساعة|ساعات|hour|hours|h)/i

export interface QuickAdd {
  title: string
  dueAt?: string
  estimateMin?: number
  matched: string[]
}

const pad = (n: number) => String(n).padStart(2, '0')

export function parseQuickAdd(raw: string, now: Date = new Date()): QuickAdd {
  let text = normaliseDigits(raw).trim()
  const matched: string[] = []
  let dayOffset = 0
  let hour: number | null = null
  let minute = 0

  for (const d of DAY_WORDS) {
    const m = text.match(d.re)
    if (m) {
      dayOffset = d.offset
      matched.push(m[0])
      text = text.replace(d.re, ' ').replace(/\s+/g, ' ').trim()
      break
    }
  }

  // clock: 3:30, 15:30, 3 pm, 3 العصر
  const clock = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|ص|م)?\b/i)
  if (clock) {
    let h = Number(clock[1])
    const mins = clock[2] ? Number(clock[2]) : 0
    const suffix = (clock[3] || '').toLowerCase()
    if (suffix === 'pm' || suffix === 'م') { if (h < 12) h += 12 }
    if (suffix === 'am' || suffix === 'ص') { if (h === 12) h = 0 }
    if (!suffix && h <= 12) {
      const after = text.slice((clock.index ?? 0) + clock[0].length, (clock.index ?? 0) + clock[0].length + 12)
      const part = PART_OF_DAY.find(p => p.re.test(after))
      if (part) {
        matched.push(part.re.exec(after)![0])
        if (part.hour >= 12 && h < 12) h += 12
        text = text.replace(part.re, ' ')
      }
    }
    if (h >= 0 && h <= 23 && mins >= 0 && mins < 60) {
      hour = h
      minute = mins
      matched.push(clock[0].trim())
      text = text.replace(clock[0], ' ')
    }
  }

  if (hour === null) {
    for (const p of PART_OF_DAY) {
      const m = text.match(p.re)
      if (m) { hour = p.hour; matched.push(m[0]); text = text.replace(p.re, ' '); break }
    }
  }

  let estimateMin: number | undefined
  const dur = text.match(DURATION)
  if (dur) {
    const n = Number(dur[1])
    estimateMin = /ساعة|ساعات|hour|h\b/i.test(dur[2]) ? n * 60 : n
    matched.push(dur[0].trim())
    text = text.replace(dur[0], ' ')
  }

  let dueAt: string | undefined
  if (hour !== null || dayOffset !== 0) {
    const d = new Date(now)
    d.setDate(d.getDate() + dayOffset)
    d.setHours(hour ?? 9, minute, 0, 0)
    dueAt = d.toISOString()
  }

  const title = text
    .replace(/(لمدة|لمده|for)\s*\d+\s*(دقيقة|دقايق|دقيقه|ساعة|ساعات|ساعتين|min|mins|minutes|hours)/gi, ' ')
    .replace(/\d+\s*(دقيقة|دقايق|دقيقه|ساعة|ساعات|ساعتين|min|mins|minutes|hours)/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s،,.-]+|[\s،,.-]+$/g, '')
    .trim()

  return { title: title || raw.trim(), dueAt, estimateMin, matched }
}

/** Browser speech recognition (Arabic Egypt by default). Returns a stop handle. */
export function listenOnce(
  onResult: (text: string) => void,
  onEnd: () => void,
  lang = 'ar-EG',
): (() => void) | null {
  const bridge = (window as unknown as { FreeWayNative?: { speakOnce?: () => void } }).FreeWayNative
  if (bridge?.speakOnce) {
    // native RecognizerIntent in the app shell; the browser path below stays as the fallback
    const w2 = window as unknown as { __fwSpeech?: ((t: string) => void) | null; __fwSpeechError?: ((e: string) => void) | null }
    w2.__fwSpeech = (text: string) => { onResult(text); onEnd() }
    w2.__fwSpeechError = () => onEnd()
    bridge.speakOnce()
    return () => { w2.__fwSpeech = null; w2.__fwSpeechError = null }
  }

  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
  const Ctor = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as
    | (new () => {
        lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean
        start: () => void; stop: () => void
        onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null
        onend: (() => void) | null
        onerror: (() => void) | null
      })
    | undefined
  if (!Ctor) return null
  const rec = new Ctor()
  rec.lang = lang
  rec.interimResults = false
  rec.maxAlternatives = 1
  rec.continuous = false
  rec.onresult = (e) => onResult(e.results[0][0].transcript)
  rec.onend = onEnd
  rec.onerror = onEnd
  rec.start()
  return () => rec.stop()
}

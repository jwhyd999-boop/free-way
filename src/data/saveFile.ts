/* ============================================================
   FREE WAY — saving a file the user asked for
   In the app the WebView cannot download a blob, so the bytes go
   through the native bridge into the Downloads folder. If that fails
   the text is shared instead. In a browser it is a normal download.
   Nothing here ends in silence: the caller always gets a result.
   ============================================================ */
import { native, shareText } from '../native'

export type SaveResult = 'saved' | 'shared' | 'downloaded' | 'failed'

/** UTF-8 text → base64 without blowing the stack on a big backup. */
export function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  return btoa(bin)
}

export async function saveTextFile(name: string, mime: string, text: string): Promise<SaveResult> {
  const n = native()
  if (n) {
    try {
      if (typeof n.saveFile === 'function') {
        const where = n.saveFile(name, mime, toBase64(text))
        if (where) return 'saved'
      }
    } catch {
      // fall through to the share sheet
    }
    try {
      await shareText(text)
      return 'shared'
    } catch {
      return 'failed'
    }
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    URL.revokeObjectURL(url)
    return 'downloaded'
  } catch {
    return 'failed'
  }
}

export const SAVE_MESSAGE: Record<SaveResult, string> = {
  saved: 'اتحفظ الملف في التنزيلات',
  shared: 'فتحت المشاركة بالملف كنص',
  downloaded: 'اتنزل الملف',
  failed: 'مقدرتش أحفظ الملف'
}

import { useApp } from '../store'
import { getGoogleError } from '../googleDebug'
import { Sheet } from '../ui'

interface Caps {
  version?: string
  google?: boolean
  speech?: boolean
  service?: boolean
  android?: number
}

function readCaps(): Caps {
  const bridge = (window as unknown as { FreeWayNative?: { capabilities?: () => string } }).FreeWayNative
  if (!bridge?.capabilities) return {}
  try { return JSON.parse(bridge.capabilities()) as Caps } catch { return {} }
}

function Row({ ok, label, detail }: { ok: boolean | null; label: string; detail?: string }) {
  return (
    <div className="diag-row">
      <span className={'diag-mark' + (ok === null ? ' idle' : ok ? ' ok' : ' bad')} aria-hidden="true">
        {ok === null
          ? <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 12h12" /></svg>
          : ok
            ? <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
            : <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>}
      </span>
      <span className="diag-label">{label}</span>
      {detail && <span className="diag-detail">{detail}</span>}
    </div>
  )
}

export function Diagnostics({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const caps = open ? readCaps() : {}
  const native = typeof window !== 'undefined' && !!(window as unknown as { FreeWayNative?: unknown }).FreeWayNative
  const gErr = getGoogleError()
  const rawNotif = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  const notif = L(
    rawNotif === 'granted' ? 'مسموح' : rawNotif === 'denied' ? 'مرفوض' : rawNotif === 'default' ? 'لسه ما اتسألش' : 'المتصفح مش بيدعمها',
    rawNotif === 'granted' ? 'allowed' : rawNotif === 'denied' ? 'blocked' : rawNotif === 'default' ? 'not asked yet' : 'not supported'
  )

  return (
    <Sheet open={open} onClose={onClose} title={L('تشخيص التطبيق', 'App diagnostics')}>
      <p className="diag-lead">
        {native
          ? L('بنتأكد إيه اللي شغال فعلاً على الجهاز ده.', 'What actually works on this device.')
          : L('انت على المتصفح دلوقتي. التشخيص الكامل بيظهر جوه تطبيق أندرويد.', 'You are in the browser. The full check appears inside the Android app.')}
      </p>
      {native && (<div className="diag-list">
        <Row ok={true} label={L('إصدار الواجهة', 'Web build')} detail={typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : '—'} />
        <Row ok={native} label={L('قشرة التطبيق', 'App shell')} detail={native ? L('متصل', 'connected') : L('متصفح', 'browser')} />
        <Row ok={native ? (caps.version ? true : null) : null} label={L('الإصدار', 'Version')} detail={caps.version ? 'FREE WAY ' + caps.version : L('ويب', 'web')} />
        <Row ok={native ? !!caps.google : null} label={L('الدخول بجوجل', 'Google sign-in')} detail={native ? (caps.google ? L('متوصل', 'wired') : L('مش متوصل', 'not wired')) : L('متصفح', 'browser')} />
        <Row ok={gErr.message ? false : null} label={L('آخر خطأ جوجل', 'Last Google error')} detail={gErr.message ? gErr.message : L('مفيش', 'none')} />
        <Row ok={native ? !!caps.speech : null} label={L('إدخال الصوت', 'Voice input')} detail={native ? (caps.speech ? L('محرك الكلام موجود', 'recognizer present') : L('مفيش محرك كلام', 'no recognizer')) : L('صوت المتصفح', 'browser speech')} />
        <Row ok={native ? !!caps.service : null} label={L('مؤقت في الخلفية', 'Background timer')} detail={native ? (caps.service ? L('شغال', 'running service') : L('مش متوصل', 'not wired')) : L('متصفح', 'browser')} />
        <Row ok={rawNotif === 'granted'} label={L('الإشعارات', 'Notifications')} detail={notif} />
        <Row ok={caps.android ? true : null} label={L('أندرويد', 'Android')} detail={caps.android ? L('إصدار ' + caps.android, 'API ' + caps.android) : '—'} />
      </div>)}
      {!native && (
        <div className="diag-list">
          <Row ok={true} label={L('إصدار الواجهة', 'Web build')} detail={typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : '—'} />
          <Row ok={rawNotif === 'granted' ? true : null} label={L('إشعارات المتصفح', 'Browser notifications')} detail={notif} />
        </div>
      )}
      <button className="btn primary block" style={{ marginTop: 14 }} onClick={onClose}>{L('تمام', 'Done')}</button>
    </Sheet>
  )
}

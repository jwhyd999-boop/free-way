import { FwIcon } from '../icons'
import { useApp } from '../store'
import type { Theme } from '../core'

interface ThemeDef { id: Theme; ar: string; en: string; bg: string; surface: string; accent: string; text: string; muted: string }

export const THEMES: ThemeDef[] = [
  { id: 'light', ar: 'ورق دافي', en: 'Warm paper', bg: '#FAF7F4', surface: '#FFFFFF', accent: '#F2603C', text: '#1B1714', muted: '#8B8178' },
  { id: 'sand', ar: 'رمل', en: 'Sand', bg: '#F6F1E8', surface: '#FFFDF8', accent: '#F2603C', text: '#241C12', muted: '#8A7B66' },
  { id: 'sage', ar: 'زيتون', en: 'Sage', bg: '#F1F5F1', surface: '#FFFFFF', accent: '#F2603C', text: '#14211A', muted: '#71857A' },
  { id: 'ocean', ar: 'بحر', en: 'Ocean', bg: '#F0F5FA', surface: '#FFFFFF', accent: '#F2603C', text: '#0F1A24', muted: '#6E7F8D' },
  { id: 'rose', ar: 'ورد', en: 'Rose', bg: '#FBF3F5', surface: '#FFFFFF', accent: '#F2603C', text: '#231419', muted: '#8B737A' },
  { id: 'dark', ar: 'ليل', en: 'Night', bg: '#121014', surface: '#1A171C', accent: '#F2603C', text: '#F6F1EC', muted: '#9C948C' },
  { id: 'graphite', ar: 'جرافيت', en: 'Graphite', bg: '#101112', surface: '#1A1B1D', accent: '#FF7A45', text: '#F2F2F0', muted: '#8F8F8C' },
  { id: 'midnight', ar: 'منتصف الليل', en: 'Midnight', bg: '#0B0F14', surface: '#141A21', accent: '#FF7A45', text: '#EAF1F8', muted: '#7F8C99' }
]

export function Themes() {
  const lang = useApp(s => s.settings.lang)
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)
  const { settings, saveSettings, notify } = useApp()

  return (
    <div>
      <div className="hello" style={{ marginBottom: 12 }}>
        <h1>{L('الثيمات', 'Themes')}</h1>
        <p>{L('اختار اللي يريحك', 'Pick what feels right')}</p>
      </div>

      <div className="theme-grid">
        {THEMES.map(th => {
          const on = settings.theme === th.id
          return (
            <button key={th.id} className={'theme-card' + (on ? ' on' : '')}
              style={{ background: th.surface, color: th.text, borderColor: on ? th.accent : undefined }}
              onClick={() => { saveSettings({ theme: th.id, accent: th.accent }); notify(L('الثيم اتغير', 'Theme applied')) }}>
              <div className="theme-preview" style={{ background: th.bg }}>
                <span style={{ background: th.accent }} />
                <span style={{ background: th.surface }} />
                <span style={{ background: th.muted, opacity: .45 }} />
              </div>
              <div className="theme-name">
                <b>{lang === 'ar' ? th.ar : th.en}</b>
                {on && <span style={{ color: th.accent }}><FwIcon name="checkCircle" size={16} /></span>}
              </div>
            </button>
          )
        })}
      </div>

      <p className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 8 }}>
        {L('الثيم بيفضل محفوظ على جهازك', 'Your theme is saved on your device')}
      </p>
    </div>
  )
}

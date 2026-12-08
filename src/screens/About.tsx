import { useApp } from '../store'
import { useNav } from '../nav'
import { FwIcon } from '../icons'
import { APP_NAME, OWNER, OWNER_EN, YEAR, LICENSE, SOURCE_URL, APP_VERSION } from '../legal'

export function About() {
  const lang = useApp(s => s.settings.lang)
  const { setScreen } = useNav()
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en)

  return (
    <div>
      <div className="hello" style={{ marginBottom: 14 }}>
        <h1>{L('عن التطبيق', 'About')}</h1>
        <p>{APP_NAME}</p>
      </div>

      <div className="card tight">
        <div className="settings-row">
          <span className="ic"><FwIcon name="sparkles" size={18} /></span>
          <span className="lb"><b>{APP_NAME}</b><span>{L('تطبيق تنظيم الوقت', 'A time-organising app')}</span></span>
        </div>
        <div className="settings-row">
          <span className="ic"><FwIcon name="gear" size={18} /></span>
          <span className="lb"><b>{L('الإصدار', 'Version')}</b><span>{APP_VERSION}</span></span>
        </div>
        <div className="settings-row">
          <span className="ic"><FwIcon name="user" size={18} /></span>
          <span className="lb">
            <b>{L('المالك', 'Owner')}</b>
            <span>{L(`${APP_NAME} ملك ${OWNER}`, `${APP_NAME} is owned by ${OWNER_EN}`)}</span>
          </span>
        </div>
        <div className="settings-row">
          <span className="ic"><FwIcon name="journal" size={18} /></span>
          <span className="lb">
            <b>{L('التصميم والتطوير', 'Design and development')}</b>
            <span>{L(OWNER, OWNER_EN)}</span>
          </span>
        </div>
        <a className="settings-row" href={SOURCE_URL} target="_blank" rel="noreferrer noopener">
          <span className="ic"><FwIcon name="page" size={18} /></span>
          <span className="lb"><b>{L('الكود المصدري', 'Source code')}</b><span>github.com/jwhyd999-boop/free-way</span></span>
          <span className="muted">›</span>
        </a>
      </div>

      <div className="card tight" style={{ marginTop: 12 }}>
        <p style={{ fontSize: 13, lineHeight: 1.8 }}>
          {L(
            `© ${YEAR} ${APP_NAME} — ملك ${OWNER}. جميع الحقوق محفوظة.`,
            `© ${YEAR} ${APP_NAME} — owned by ${OWNER_EN}. All rights reserved.`
          )}
        </p>
        <p className="muted" style={{ fontSize: 12, lineHeight: 1.8, marginTop: 6 }}>
          {L(
            `الاستخدام والتعديل مسموح بموجب رخصة ${LICENSE}. الرخصة مش بتنقل حقوق النشر: الحقوق تفضل لصاحبها، وأي حد يستخدم الكود يلتزم بنفس الرخصة.`,
            `Use and modification are allowed under the ${LICENSE} licence. The licence does not transfer copyright: it stays with the owner, and anyone using the code keeps the same licence.`
          )}
        </p>
      </div>

      <button className="btn block" style={{ marginTop: 14 }} onClick={() => setScreen('settings')}>
        {L('رجوع', 'Back')}
      </button>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { useApp } from '../store'
import { useT } from '../ui'
import { FwIcon } from '../icons'
import { analytics, ymd } from '../core'

export function Analytics() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { tasks, sessions, habits, habitLogs, projects } = useApp()
  const [range, setRange] = useState(7)
  const a = useMemo(() => analytics(tasks, sessions, habits, habitLogs, range), [tasks, sessions, habits, habitLogs, range])
  const max = Math.max(1, ...a.byDay.map(d => d.done))
  const byProject = projects.map(p => {
    const pts = tasks.filter(x => x.projectId === p.id)
    return { p, total: pts.length, done: pts.filter(x => x.status === 'done').length }
  }).filter(x => x.total > 0)

  const exportCsv = () => {
    const rows = [['date', 'completed', 'focusMinutes'], ...a.byDay.map(d => [d.date, String(d.done), String(d.focus)])]
    const csv = rows.map(r => r.join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a2 = document.createElement('a')
    a2.href = url; a2.download = `freeway-analytics-${ymd(new Date())}.csv`; a2.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <div className="hello" style={{ marginBottom: 10 }}>
        <h1>{t('analytics')}</h1>
        <p>{lang === 'ar' ? 'أرقام من بياناتك الحقيقية بس' : 'Numbers from your real data only'}</p>
      </div>

      <div className="seg" style={{ marginBottom: 12 }}>
        {[7, 30, 90].map(d => (
          <button key={d} className={range === d ? 'on' : ''} onClick={() => setRange(d)}>{d} {t('days')}</button>
        ))}
      </div>

      {!a.enough ? (
        <div className="card"><div className="empty">{t('noData')}<br /><span style={{ fontSize: 12 }}>{t('noDataHint')}</span></div></div>
      ) : (
        <>
          <div className="card">
            <div className="h-row"><h3>{t('doneCount')}</h3><span className="pill accent">{a.doneTotal}</span></div>
            <div className="bars">
              {a.byDay.map(d => <i key={d.date} className={d.done ? 'on' : ''} style={{ height: Math.max(4, (d.done / max) * 92) }} title={`${d.date}: ${d.done}`} />)}
            </div>
            <div className="muted" style={{ marginTop: 6 }}>{a.byDay[0]?.date} <FwIcon name="arrowRight" size={12} /> {a.byDay[a.byDay.length - 1]?.date}</div>
          </div>

          <div className="card">
            <div className="stat-grid">
              <div className="stat"><b>{a.focusTotal}</b><span>{t('focus')} ({t('minutes')})</span></div>
              <div className="stat"><b>{a.overdue}</b><span>{t('overdue')}</span></div>
              <div className="stat"><b>{a.postponed}</b><span>{t('postponed')}</span></div>
            </div>
            <div className="stat-grid" style={{ marginTop: 9 }}>
              <div className="stat"><b>{a.estimate}</b><span>{t('estimate')}</span></div>
              <div className="stat"><b>{a.actual}</b><span>{lang === 'ar' ? 'الفعلي' : 'Actual'}</span></div>
              <div className="stat"><b>{a.habitRate}%</b><span>{t('habits')}</span></div>
            </div>
            {a.estimate > 0 && a.actual > 0 && (
              <p className="muted" style={{ marginTop: 10, fontSize: 12 }}>
                {a.actual > a.estimate
                  ? (lang === 'ar' ? `بتاخد وقت أطول من تقديرك بحوالي ${Math.round(((a.actual - a.estimate) / a.estimate) * 100)}٪` : `You take about ${Math.round(((a.actual - a.estimate) / a.estimate) * 100)}% longer than estimated`)
                  : (lang === 'ar' ? 'تقديرك للوقت قريب من الواقع' : 'Your estimates are close to reality')}
              </p>
            )}
          </div>

          {byProject.length > 0 && (
            <div className="card">
              <div className="h-row"><h3>{t('projects')}</h3></div>
              {byProject.map(({ p, total, done }) => (
                <div key={p.id} style={{ padding: '8px 0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, fontWeight: 700 }}>
                    <span>{p.emoji} {p.name}</span><span className="muted">{done}/{total}</span>
                  </div>
                  <div className="proj-bar"><i style={{ width: Math.round((done / total) * 100) + '%', background: p.color }} /></div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <button className="btn block" onClick={exportCsv}>{t('export')} CSV</button>
    </div>
  )
}

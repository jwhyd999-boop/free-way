import { useMemo, useState } from 'react'
import { useApp } from '../store'
import { useT } from '../ui'
import { FwIcon } from '../icons'
import { analytics, ymd } from '../core'
import { format, parseISO } from 'date-fns'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'

export function Analytics() {
  const t = useT()
  const lang = useApp(s => s.settings.lang)
  const { tasks, sessions, habits, habitLogs, projects } = useApp()
  const [range, setRange] = useState(7)
  const a = useMemo(() => analytics(tasks, sessions, habits, habitLogs, range), [tasks, sessions, habits, habitLogs, range])
  const chart = a.byDay.map(d => ({
    day: format(parseISO(d.date), 'd/M'),
    done: d.done,
    focus: d.focus
  }))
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
            <div className="h-[132px] mt-1" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chart} margin={{ top: 6, right: 8, bottom: 0, left: -14 }}>
                  <defs>
                    <linearGradient id="fwDone" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.42} />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} allowDecimals={false} width={30} />
                  <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--r-xl)', fontSize: 12 }} labelStyle={{ color: 'var(--muted)' }} />
                  <Area type="monotone" dataKey="done" stroke="var(--accent)" strokeWidth={2.4} fill="url(#fwDone)" dot={false} activeDot={{ r: 4 }} />
                </AreaChart>
              </ResponsiveContainer>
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
            {a.focusTotal > 0 && (
              <div className="h-[110px] mt-1.5" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chart} margin={{ top: 6, right: 8, bottom: 0, left: -14 }}>
                    <defs>
                      <linearGradient id="fwFocus" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--accent-2, #8b5cf6)" stopOpacity={0.38} />
                        <stop offset="100%" stopColor="var(--accent-2, #8b5cf6)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                    <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--r-xl)', fontSize: 12 }} labelStyle={{ color: 'var(--muted)' }} />
                    <Area type="monotone" dataKey="focus" stroke="var(--accent-2, #8b5cf6)" strokeWidth={2.2} fill="url(#fwFocus)" dot={false} activeDot={{ r: 4 }} />
                  </AreaChart>
                </ResponsiveContainer>
                <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{t('focus')} ({t('minutes')})</div>
              </div>
            )}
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

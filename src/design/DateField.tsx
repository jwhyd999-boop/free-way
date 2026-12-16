/* ============================================================
   FREE WAY — date field
   The native date input shows the phone's own format, so a date can
   read "12/16/2026" inside an Arabic screen. This one is day, month
   name and year, all Arabic. Value in and out is "YYYY-MM-DD".
   ============================================================ */
import { MONTHS_AR } from '../core'

const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate()
const pad = (n: number) => String(n).padStart(2, '0')

export function DateField({
  value,
  onChange,
  label
}: {
  value: string
  onChange: (next: string) => void
  label: string
}) {
  const [y, m, d] = value.split('-').map(Number)
  const thisYear = new Date().getFullYear()
  const years: number[] = []
  for (let i = thisYear - 1; i <= thisYear + 6; i++) years.push(i)
  if (!years.includes(y)) years.push(y)
  years.sort((a, b) => a - b)

  // moving to a shorter month pulls the day back: 31 January → 28 February
  const emit = (ny: number, nm: number, nd: number) =>
    onChange(`${ny}-${pad(nm)}-${pad(Math.min(nd, daysIn(ny, nm)))}`)

  return (
    <div className="fw-timefield" role="group" aria-label={label}>
      <select className="fw-input fw-input--sm" value={d} onChange={e => emit(y, m, Number(e.target.value))} aria-label={`${label} اليوم`}>
        {Array.from({ length: daysIn(y, m) }, (_, i) => i + 1).map(n => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <select className="fw-input fw-input--sm" value={m} onChange={e => emit(y, Number(e.target.value), d)} aria-label={`${label} الشهر`}>
        {MONTHS_AR.map((name, i) => (
          <option key={name} value={i + 1}>
            {name}
          </option>
        ))}
      </select>
      <select className="fw-input fw-input--sm" value={y} onChange={e => emit(Number(e.target.value), m, d)} aria-label={`${label} السنة`}>
        {years.map(n => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </div>
  )
}

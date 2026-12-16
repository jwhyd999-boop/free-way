/* ============================================================
   FREE WAY — time field
   The native time input follows the phone's locale, so it can show
   "12:45 PM" next to a list that says "12:30 م". This one always
   speaks the same Arabic as the rest of the app. Value in and out
   is a 24-hour "HH:MM" string, so nothing downstream changes.
   ============================================================ */
import { cn } from './primitives'

const pad = (n: number) => String(n).padStart(2, '0')

export function TimeField({
  value,
  onChange,
  label
}: {
  value: string
  onChange: (next: string) => void
  /** names the group and each control for screen readers and tests */
  label: string
}) {
  const [hh, mm] = value.split(':').map(Number)
  const pm = hh >= 12
  const hour12 = hh % 12 === 0 ? 12 : hh % 12

  const emit = (h12: number, m: number, isPm: boolean) => onChange(`${pad((h12 % 12) + (isPm ? 12 : 0))}:${pad(m)}`)

  const minutes = Array.from({ length: 12 }, (_, i) => i * 5)
  if (!minutes.includes(mm)) minutes.push(mm)
  minutes.sort((a, b) => a - b)

  return (
    <div className="fw-timefield" role="group" aria-label={label}>
      <select
        className="fw-input fw-input--sm"
        value={hour12}
        onChange={e => emit(Number(e.target.value), mm, pm)}
        aria-label={`${label} الساعة`}
      >
        {Array.from({ length: 12 }, (_, i) => i + 1).map(h => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span className="fw-timefield__sep" aria-hidden="true">
        :
      </span>
      <select
        className="fw-input fw-input--sm"
        value={mm}
        onChange={e => emit(hour12, Number(e.target.value), pm)}
        aria-label={`${label} الدقيقة`}
      >
        {minutes.map(m => (
          <option key={m} value={m}>
            {pad(m)}
          </option>
        ))}
      </select>
      <div className="fw-timefield__ap">
        {(
          [
            ['ص', false],
            ['م', true]
          ] as const
        ).map(([text, isPm]) => (
          <button
            key={text}
            type="button"
            className={cn('fw-chip', pm === isPm && 'fw-chip--gold')}
            aria-pressed={pm === isPm}
            aria-label={`${label} ${text === 'ص' ? 'صباحًا' : 'مساءً'}`}
            onClick={() => emit(hour12, mm, isPm)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

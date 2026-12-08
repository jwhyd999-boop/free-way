// One stroke icon set for the whole app: same 24 grid, same 1.8 stroke, round caps.
const P: Record<string, string[]> = {
  today: ['M12 3.5v2.2M12 18.3v2.2M4.6 12H2.4M21.6 12h-2.2M6.7 6.7 5.2 5.2M18.8 18.8l-1.5-1.5M17.3 6.7l1.5-1.5M5.2 18.8l1.5-1.5', 'M12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2Z'],
  tasks: ['M9 5.5h11M9 12h11M9 18.5h7', 'M3.4 5.6l1.5 1.5 2.4-2.6', 'M3.4 12.1l1.5 1.5 2.4-2.6', 'M3.4 18.6l1.5 1.5 2.4-2.6'],
  notes: ['M6 3.5h8.5L19 8v12.5H6z', 'M14 3.8V8h4.4', 'M9 12.5h6M9 16h4'],
  boards: ['M4 4.5h4.6v15H4zM9.7 4.5h4.6v9.6H9.7zM15.4 4.5H20v6.4h-4.6z'],
  habits: ['M4.5 9.5a4 4 0 0 1 4-4h9', 'M14.5 3l3 2.5-3 2.5', 'M19.5 14.5a4 4 0 0 1-4 4h-9', 'M9.5 21l-3-2.5 3-2.5'],
  goals: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 16.6a4.6 4.6 0 1 0 0-9.2 4.6 4.6 0 0 0 0 9.2Z', 'M12 13.4a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8Z'],
  focus: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7.5V12l3 1.8'],
  calendar: ['M4.5 6.5h15v13h-15z', 'M4.5 10.5h15', 'M8.5 4v3.5M15.5 4v3.5'],
  inbox: ['M3.5 12.5h4l1.5 2.5h6l1.5-2.5h4', 'M5.6 5.5h12.8l2.1 7v6h-17v-6z']
}

export function FwIcon({ name, size = 24, className }: { name: keyof typeof P | string; size?: number; className?: string }) {
  const paths = P[name] ?? P.today
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths.map((d, i) => <path key={i} d={d} />)}
    </svg>
  )
}

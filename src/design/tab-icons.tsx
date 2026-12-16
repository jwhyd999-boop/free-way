/* ============================================================
   FREE WAY — tab icons (drawn for this app)
   Five shapes for the shelf, hand-drawn on a 26×26 grid with a
   2px inset. Each icon is two filled layers: a base shape and a
   lighter accent laid on top, so it reads as one object with
   depth instead of a thin line. Nothing here comes from an icon
   library, and no library is imported by this file.
   ============================================================ */

export type TabIconProps = { size?: number; active?: boolean }

/** The one gradient the active tab uses. Rendered once, in the shell. */
export function TabIconDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
      <defs>
        <linearGradient id="fw-tab-grad" x1="0.15" y1="0" x2="0.75" y2="1">
          <stop offset="0%" stopColor="#FFE7BC" />
          <stop offset="52%" stopColor="#F0BE72" />
          <stop offset="100%" stopColor="#C98A34" />
        </linearGradient>
      </defs>
    </svg>
  )
}

const BASE_ON = 'url(#fw-tab-grad)'
// the resting colour comes from a token so the light theme can darken it
const BASE_OFF = 'var(--fw-tab-off)'
const LIGHT_ON = 'rgba(255,252,244,.72)'
const LIGHT_OFF = 'var(--fw-tab-off-2)'

/** النهاردة — a sun coming up over the horizon. */
export function TodayIcon({ size = 26, active = false }: TabIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true" focusable="false">
      <path
        d="M3.6 16.6a9.4 9.4 0 0 1 18.8 0Z"
        fill={active ? BASE_ON : BASE_OFF}
      />
      <path d="M13 7.1a6.6 6.6 0 0 1 6.4 8.2H6.6A6.6 6.6 0 0 1 13 7.1Z" fill={active ? LIGHT_ON : LIGHT_OFF} />
      <rect x="2.2" y="18" width="21.6" height="3.1" rx="1.55" fill={active ? BASE_ON : BASE_OFF} />
    </svg>
  )
}

/** المهام — a card holding three rows. */
export function TasksIcon({ size = 26, active = false }: TabIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true" focusable="false">
      <path
        d="M4.4 3.9h17.2a3 3 0 0 1 3 3v12.2a3 3 0 0 1-3 3H4.4a3 3 0 0 1-3-3V6.9a3 3 0 0 1 3-3Z"
        fill={active ? BASE_ON : BASE_OFF}
      />
      <rect x="6.1" y="7.6" width="12.4" height="2.9" rx="1.45" fill={active ? LIGHT_ON : LIGHT_OFF} />
      <rect x="6.1" y="11.6" width="9.1" height="2.9" rx="1.45" fill={active ? LIGHT_ON : LIGHT_OFF} />
      <rect x="6.1" y="15.6" width="12.4" height="2.9" rx="1.45" fill={active ? LIGHT_ON : LIGHT_OFF} />
    </svg>
  )
}

/** فلوس — a wallet with a clasp. */
export function MoneyIcon({ size = 26, active = false }: TabIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true" focusable="false">
      <path
        d="M5.1 6.4h15a3.6 3.6 0 0 1 3.6 3.6v8.1a3.6 3.6 0 0 1-3.6 3.6h-15a3.6 3.6 0 0 1-3.6-3.6v-8.1a3.6 3.6 0 0 1 3.6-3.6Z"
        fill={active ? BASE_ON : BASE_OFF}
      />
      <path
        d="M6 6.4h13.2a2.2 2.2 0 0 1 0 4.4H6a2.2 2.2 0 0 1 0-4.4Z"
        fill={active ? LIGHT_ON : LIGHT_OFF}
      />
      <path d="M18.4 12.9h4.2a1.7 1.7 0 0 1 1.7 1.7v1.7a1.7 1.7 0 0 1-1.7 1.7h-4.2a2.55 2.55 0 0 1 0-5.1Z" fill={active ? LIGHT_ON : LIGHT_OFF} />
      <circle cx="19.1" cy="15.4" r="1.1" fill={active ? BASE_ON : BASE_OFF} />
    </svg>
  )
}

/** البورد — three columns of different heights. */
export function BoardsIcon({ size = 26, active = false }: TabIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true" focusable="false">
      <path
        d="M3.4 4.2h4.2a2.2 2.2 0 0 1 2.2 2.2v13a2.2 2.2 0 0 1-2.2 2.2H3.4a2.2 2.2 0 0 1-2.2-2.2V6.4a2.2 2.2 0 0 1 2.2-2.2Z"
        fill={active ? BASE_ON : BASE_OFF}
      />
      <path
        d="M11.3 4.2h4.2a2.2 2.2 0 0 1 2.2 2.2v8.2a2.2 2.2 0 0 1-2.2 2.2h-4.2a2.2 2.2 0 0 1-2.2-2.2V6.4a2.2 2.2 0 0 1 2.2-2.2Z"
        fill={active ? BASE_ON : BASE_OFF}
      />
      <path
        d="M19.2 4.2h4.2a2.2 2.2 0 0 1 2.2 2.2v4.8a2.2 2.2 0 0 1-2.2 2.2h-4.2a2.2 2.2 0 0 1-2.2-2.2V6.4a2.2 2.2 0 0 1 2.2-2.2Z"
        fill={active ? BASE_ON : BASE_OFF}
      />
      <rect x="2.2" y="5.6" width="6.6" height="2.6" rx="1.3" fill={active ? LIGHT_ON : LIGHT_OFF} />
      <rect x="10.1" y="5.6" width="6.6" height="2.6" rx="1.3" fill={active ? LIGHT_ON : LIGHT_OFF} />
      <rect x="18" y="5.6" width="6.6" height="2.6" rx="1.3" fill={active ? LIGHT_ON : LIGHT_OFF} />
    </svg>
  )
}

/** المعرفة — an open book. */
export function NotesIcon({ size = 26, active = false }: TabIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true" focusable="false">
      <path
        d="M12.4 6.9c-1.9-1.3-4.5-1.9-7.7-1.7a1.7 1.7 0 0 0-1.6 1.7v11.3c0 1 .8 1.8 1.8 1.7 2.9-.1 5.4.5 7.5 1.7V6.9Z"
        fill={active ? BASE_ON : BASE_OFF}
      />
      <path
        d="M13.6 6.9c1.9-1.3 4.5-1.9 7.7-1.7a1.7 1.7 0 0 1 1.6 1.7v11.3c0 1-.8 1.8-1.8 1.7-2.9-.1-5.4.5-7.5 1.7V6.9Z"
        fill={active ? BASE_ON : BASE_OFF}
      />
      <rect x="5.4" y="8.4" width="4.6" height="1.9" rx="0.95" fill={active ? LIGHT_ON : LIGHT_OFF} />
      <rect x="5.4" y="11.6" width="3.4" height="1.9" rx="0.95" fill={active ? LIGHT_ON : LIGHT_OFF} />
      <rect x="16" y="8.4" width="4.6" height="1.9" rx="0.95" fill={active ? LIGHT_ON : LIGHT_OFF} />
      <rect x="16" y="11.6" width="3.4" height="1.9" rx="0.95" fill={active ? LIGHT_ON : LIGHT_OFF} />
    </svg>
  )
}

export const TAB_ICONS = {
  today: TodayIcon,
  tasks: TasksIcon,
  money: MoneyIcon,
  boards: BoardsIcon,
  notes: NotesIcon
} as const

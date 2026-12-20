/* ============================================================
   FREE WAY — the theme
   One attribute on <html> flips every token. Nothing in a screen
   knows which theme it is drawing.
   ============================================================ */
export type Mode = 'dark' | 'light'

export const applyTheme = (mode?: string): Mode => {
  const next: Mode = mode === 'light' ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  document.documentElement.style.colorScheme = next
  // the status bar of the phone should match the paper it sits above
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', next === 'light' ? '#f4f6fb' : '#070b14')
  return next
}

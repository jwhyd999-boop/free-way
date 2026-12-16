/* ============================================================
   FREE WAY — the theme
   One attribute on <html> flips every token. Nothing in a screen
   knows which theme it is drawing.
   ============================================================ */
export type Mode = 'dark' | 'light'

export const applyTheme = (mode?: string): Mode => {
  const next: Mode = mode === 'light' ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  // the status bar of the phone should match the paper it sits above
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', next === 'light' ? '#fbf7f3' : '#06070A')
  return next
}

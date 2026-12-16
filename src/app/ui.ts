import { create } from 'zustand'

/** UI state only: nothing here is user data, so nothing here is persisted. */
interface UiState {
  quickAdd: boolean
  openQuickAdd: () => void
  closeQuickAdd: () => void
  moneySheet: boolean
  openMoneySheet: () => void
  closeMoneySheet: () => void
  palette: boolean
  openPalette: () => void
  closePalette: () => void
}

export const useUi = create<UiState>(set => ({
  quickAdd: false,
  openQuickAdd: () => set({ quickAdd: true }),
  closeQuickAdd: () => set({ quickAdd: false }),
  moneySheet: false,
  openMoneySheet: () => set({ moneySheet: true }),
  closeMoneySheet: () => set({ moneySheet: false }),
  palette: false,
  openPalette: () => set({ palette: true }),
  closePalette: () => set({ palette: false })
}))

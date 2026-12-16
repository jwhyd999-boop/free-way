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
  /** true once the PIN has been entered, or just set, in this session */
  appUnlocked: boolean
  markUnlocked: () => void
  markLocked: () => void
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
  closePalette: () => set({ palette: false }),
  appUnlocked: false,
  markUnlocked: () => set({ appUnlocked: true }),
  markLocked: () => set({ appUnlocked: false })
}))

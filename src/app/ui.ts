import { create } from 'zustand'

/** UI state only: nothing here is user data, so nothing here is persisted. */
interface UiState {
  quickAdd: boolean
  openQuickAdd: () => void
  closeQuickAdd: () => void
}

export const useUi = create<UiState>(set => ({
  quickAdd: false,
  openQuickAdd: () => set({ quickAdd: true }),
  closeQuickAdd: () => set({ quickAdd: false })
}))

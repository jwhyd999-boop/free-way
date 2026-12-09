import { create } from 'zustand'

export type ScreenName = 'home' | 'tasks' | 'boards' | 'money' | 'notes' | 'more' | 'calendar' | 'habits' | 'focus' | 'analytics' | 'settings' | 'goals' | 'account' | 'themes' | 'notifications' | 'about'

interface NavState {
  screen: ScreenName
  setScreen: (s: ScreenName) => void
  taskId: string | null
  offerOpen: boolean
  setOfferOpen: (v: boolean) => void
  openTask: (id: string | null) => void
  newTask: boolean
  setNewTask: (v: boolean) => void
  capture: boolean
  setCapture: (v: boolean) => void
  palette: boolean
  setPalette: (v: boolean) => void
  boardProject: string | null
  setBoardProject: (id: string | null) => void
  pageId: string | null
  setPageId: (id: string | null) => void
}

const SCREENS: ScreenName[] = ['home','tasks','money','boards','notes','more','calendar','habits','focus','analytics','settings','goals','account','themes','notifications']
const hashScreen = (): ScreenName => {
  const h = (typeof location !== 'undefined' ? location.hash.replace('#', '') : '') as ScreenName
  return SCREENS.includes(h) ? h : 'home'
}

export const useNav = create<NavState>(set => ({
  screen: hashScreen(),
  setScreen: s => set({ screen: s }),
  taskId: null,
  openTask: id => set({ taskId: id }),
  newTask: false,
  setNewTask: v => set({ newTask: v }),
  offerOpen: false,
  setOfferOpen: v => set({ offerOpen: v }),
  capture: false,
  setCapture: v => set({ capture: v }),
  palette: false,
  setPalette: v => set({ palette: v }),
  boardProject: null,
  setBoardProject: id => set({ boardProject: id }),
  pageId: null,
  setPageId: id => set({ pageId: id })
}))

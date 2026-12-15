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

/* Where the user has been. Android's back button walks this list back one step at a
   time; it only leaves the app once the list is empty and the screen is home. */
let backStack: ScreenName[] = []
const MAX_STACK = 40

export const useNav = create<NavState>((set, get) => ({
  screen: hashScreen(),
  setScreen: s => {
    const now = get().screen
    if (s !== now) {
      backStack.push(now)
      if (backStack.length > MAX_STACK) backStack.shift()
    }
    set({ screen: s })
  },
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

/** One step back inside the app. Returns false only when there is nowhere left to go,
    which is the one case where Android is allowed to close the app. */
export function goBackOneStep(): boolean {
  const n = useNav.getState()
  if (n.capture) { n.setCapture(false); return true }
  if (n.palette) { n.setPalette(false); return true }
  if (n.newTask) { n.setNewTask(false); return true }
  if (n.taskId) { n.openTask(null); return true }
  if (n.pageId) { n.setPageId(null); return true }
  if (n.boardProject) { n.setBoardProject(null); return true }
  if (n.offerOpen) { n.setOfferOpen(false); return true }
  const prev = backStack.pop()
  if (prev && prev !== n.screen) { useNav.setState({ screen: prev }); return true }
  if (n.screen !== 'home') { useNav.setState({ screen: 'home' }); return true }
  return false
}

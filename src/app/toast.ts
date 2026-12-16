import { create } from 'zustand'

export interface Toast {
  id: string
  text: string
  action?: { label: string; run: () => void }
}

interface ToastState {
  items: Toast[]
  push: (text: string, action?: Toast['action']) => void
  dismiss: (id: string) => void
}

let seq = 0

export const useToast = create<ToastState>(set => ({
  items: [],
  push: (text, action) => {
    const id = `t${++seq}`
    set(s => ({ items: [...s.items.slice(-2), { id, text, action }] }))
    // an undo offer has to live long enough to be read and tapped
    setTimeout(() => set(s => ({ items: s.items.filter(t => t.id !== id) })), action ? 6000 : 2800)
  },
  dismiss: id => set(s => ({ items: s.items.filter(t => t.id !== id) }))
}))

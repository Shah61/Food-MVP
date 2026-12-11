import { create } from 'zustand'
import { uid } from '@/lib/id'

export interface Toast {
  id: string
  text: string
  sub?: string
  tone: 'success' | 'info' | 'error' | 'warning'
  image?: string
  action?: { label: string; run: () => void }
  ttl: number
}

interface ToastState {
  toasts: Toast[]
  push: (t: Omit<Toast, 'id' | 'ttl'> & { ttl?: number }) => string
  dismiss: (id: string) => void
}

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t) => {
    const id = uid('t_')
    const toast: Toast = { ttl: 3200, ...t, id }
    set({ toasts: [...get().toasts.slice(-2), toast] })
    setTimeout(() => get().dismiss(id), toast.ttl)
    return id
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

export const toast = (t: Parameters<ToastState['push']>[0]) => useToasts.getState().push(t)

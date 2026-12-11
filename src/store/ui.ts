import { create } from 'zustand'
import type { AddItemArgs } from '@/ai/types'

export type SheetId = 'review' | 'menu' | 'settings'

interface ItemTarget {
  productId: string
  preset?: Partial<AddItemArgs>
  /** Editing an existing cart line. */
  lineId?: string
}

interface UiState {
  sheet: SheetId | null
  item: ItemTarget | null
  /** Bumped to ask the composer to start listening (from the welcome screen). */
  micRequest: number
  openSheet: (s: SheetId) => void
  closeSheet: () => void
  openItem: (t: ItemTarget) => void
  closeItem: () => void
  requestMic: () => void
}

export const useUi = create<UiState>((set) => ({
  sheet: null,
  item: null,
  micRequest: 0,
  openSheet: (sheet) => set({ sheet }),
  closeSheet: () => set({ sheet: null }),
  openItem: (item) => set({ item }),
  closeItem: () => set({ item: null }),
  requestMic: () => set((s) => ({ micRequest: s.micRequest + 1 })),
}))

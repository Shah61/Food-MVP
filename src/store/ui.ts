import { create } from 'zustand'
import type { AddItemArgs } from '@/ai/types'

export type SheetId = 'review' | 'menu'

interface ItemTarget {
  productId: string
  preset?: Partial<AddItemArgs>
  /** Editing an existing cart line. */
  lineId?: string
}

interface UiState {
  sheet: SheetId | null
  item: ItemTarget | null
  openSheet: (s: SheetId) => void
  closeSheet: () => void
  openItem: (t: ItemTarget) => void
  closeItem: () => void
}

export const useUi = create<UiState>((set) => ({
  sheet: null,
  item: null,
  openSheet: (sheet) => set({ sheet }),
  closeSheet: () => set({ sheet: null }),
  openItem: (item) => set({ item }),
  closeItem: () => set({ item: null }),
}))

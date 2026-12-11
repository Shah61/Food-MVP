import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { getProduct } from '@/data/menu'
import type { LineItem } from '@/data/types'
import type { AddItemArgs, LinePatch, OrderChange } from '@/ai/types'
import type { Order } from '@/services/orderTypes'
import { uid } from '@/lib/id'
import { linesCount, linesTotal, normaliseLine, sameConfig } from '@/lib/pricing'

export interface CartSnapshot {
  lines: LineItem[]
  note: string
  editingOrderId?: string
  editingBaseline?: LineItem[]
  editingBaseNote?: string
}

interface CartState extends CartSnapshot {
  aliases: Record<string, string>
  /** Bumps on every change so the tray can animate. */
  version: number
  add: (args: AddItemArgs) => OrderChange
  update: (lineId: string, patch: LinePatch, units?: number) => OrderChange | null
  remove: (lineId: string, qty?: number) => OrderChange | null
  replaceLine: (lineId: string, next: LineItem) => OrderChange | null
  clear: () => OrderChange[]
  setNote: (note: string) => void
  loadOrder: (order: Order) => void
  finishEdit: () => void
  snapshot: () => CartSnapshot
  restore: (s: CartSnapshot) => void
  resolve: (id: string) => string
}

export function buildLine(args: AddItemArgs): LineItem {
  const p = getProduct(args.productId)
  return normaliseLine({
    id: args.lineId ?? uid('l_'),
    productId: args.productId,
    qty: Math.max(1, Math.round(args.quantity ?? 1)),
    mode: args.mode ?? (p.meal?.only ? 'meal' : 'alacarte'),
    size: args.size,
    drinkId: args.drinkId,
    sideId: args.sideId,
    flavour: args.flavour,
    modifiers: args.modifiers ?? [],
    note: args.note,
  })
}

function applyPatch(line: LineItem, patch: LinePatch): LineItem {
  const next: LineItem = { ...line, modifiers: [...line.modifiers] }
  if (patch.mode) next.mode = patch.mode
  if (patch.size) next.size = patch.size
  if (patch.drinkId) {
    next.drinkId = patch.drinkId
    if (next.mode !== 'meal' && getProduct(line.productId).meal) next.mode = 'meal'
  }
  if (patch.sideId) {
    next.sideId = patch.sideId
    if (next.mode !== 'meal' && getProduct(line.productId).meal) next.mode = 'meal'
  }
  if (patch.flavour) next.flavour = patch.flavour
  if (patch.addModifiers) next.modifiers = [...new Set([...next.modifiers, ...patch.addModifiers])]
  if (patch.removeModifiers) next.modifiers = next.modifiers.filter((m) => !patch.removeModifiers!.includes(m))
  if (patch.quantity != null) next.qty = Math.max(0, Math.round(patch.quantity))
  if (patch.note != null) next.note = patch.note || undefined
  // Leaving meal mode for a sized item resets to the item's own size.
  if (patch.mode === 'alacarte') {
    delete next.drinkId
    delete next.sideId
    next.size = undefined
  }
  return next.qty === 0 ? next : normaliseLine(next)
}

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      note: '',
      aliases: {},
      version: 0,

      resolve: (id) => get().aliases[id] ?? id,

      add: (args) => {
        const line = buildLine(args)
        const lines = [...get().lines]
        const idx = lines.findIndex((l) => sameConfig(l, line))
        let change: OrderChange
        const aliases = { ...get().aliases }
        if (idx >= 0) {
          lines[idx] = { ...lines[idx], qty: lines[idx].qty + line.qty }
          if (args.lineId) aliases[args.lineId] = lines[idx].id
          change = { kind: 'added', line: { ...lines[idx], qty: line.qty }, qty: line.qty }
        } else {
          lines.push(line)
          change = { kind: 'added', line, qty: line.qty }
        }
        set({ lines, aliases, version: get().version + 1 })
        return change
      },

      update: (lineId, patch, units) => {
        const id = get().resolve(lineId)
        const lines = [...get().lines]
        const idx = lines.findIndex((l) => l.id === id)
        if (idx < 0) return null
        const original = lines[idx]
        let change: OrderChange
        if (units && units < original.qty) {
          lines[idx] = { ...original, qty: original.qty - units }
          const split = applyPatch({ ...original, id: uid('l_'), qty: units }, patch)
          lines.splice(idx + 1, 0, split)
          change = { kind: 'changed', before: { ...original, qty: units }, line: split, qty: units }
        } else {
          const next = applyPatch(original, patch)
          if (next.qty === 0) {
            lines.splice(idx, 1)
            change = { kind: 'removed', line: original, qty: original.qty }
          } else {
            lines[idx] = next
            if (next.qty !== original.qty && sameConfig(next, original)) {
              const delta = next.qty - original.qty
              change = delta > 0
                ? { kind: 'added', line: { ...next, qty: delta }, qty: delta }
                : { kind: 'removed', line: { ...next, qty: -delta }, qty: -delta }
            } else {
              change = { kind: 'changed', before: original, line: next, qty: next.qty }
            }
          }
        }
        set({ lines, version: get().version + 1 })
        return change
      },

      remove: (lineId, qty) => {
        const id = get().resolve(lineId)
        const lines = [...get().lines]
        const idx = lines.findIndex((l) => l.id === id)
        if (idx < 0) return null
        const line = lines[idx]
        let change: OrderChange
        if (qty && qty < line.qty) {
          lines[idx] = { ...line, qty: line.qty - qty }
          change = { kind: 'removed', line: { ...line, qty }, qty }
        } else {
          lines.splice(idx, 1)
          change = { kind: 'removed', line, qty: line.qty }
        }
        set({ lines, version: get().version + 1 })
        return change
      },

      replaceLine: (lineId, nextLine) => {
        const id = get().resolve(lineId)
        const lines = [...get().lines]
        const idx = lines.findIndex((l) => l.id === id)
        if (idx < 0) return null
        const before = lines[idx]
        const next = normaliseLine({ ...nextLine, id: before.id })
        lines[idx] = next
        set({ lines, version: get().version + 1 })
        return { kind: 'changed', before, line: next, qty: next.qty }
      },

      clear: () => {
        const removed = get().lines.map<OrderChange>((l) => ({ kind: 'removed', line: l, qty: l.qty }))
        set({ lines: [], note: get().editingOrderId ? get().note : '', version: get().version + 1 })
        return removed
      },

      setNote: (note) => set({ note }),

      loadOrder: (order) =>
        set({
          lines: order.lines.map((l) => ({ ...l, modifiers: [...l.modifiers] })),
          note: order.note ?? '',
          editingOrderId: order.id,
          editingBaseline: order.lines,
          editingBaseNote: order.note ?? '',
          version: get().version + 1,
        }),

      finishEdit: () =>
        set({ lines: [], note: '', editingOrderId: undefined, editingBaseline: undefined, editingBaseNote: undefined, aliases: {}, version: get().version + 1 }),

      snapshot: () => {
        const { lines, note, editingOrderId, editingBaseline, editingBaseNote } = get()
        return { lines, note, editingOrderId, editingBaseline, editingBaseNote }
      },

      restore: (s) => set({ ...s, version: get().version + 1 }),
    }),
    {
      name: 'mcd.cart.v1',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (s) => ({
        lines: s.lines,
        note: s.note,
        editingOrderId: s.editingOrderId,
        editingBaseline: s.editingBaseline,
        editingBaseNote: s.editingBaseNote,
        aliases: s.aliases,
      }),
    },
  ),
)

export const cartTotal = () => linesTotal(useCart.getState().lines)
export const cartCount = () => linesCount(useCart.getState().lines)

/** Has the cart diverged from the order being edited? */
export function editHasChanges(s: CartSnapshot) {
  if (!s.editingOrderId || !s.editingBaseline) return s.lines.length > 0
  if ((s.note ?? '') !== (s.editingBaseNote ?? '')) return true
  if (s.lines.length !== s.editingBaseline.length) return true
  return s.lines.some((l) => {
    const b = s.editingBaseline!.find((x) => x.id === l.id)
    return !b || b.qty !== l.qty || !sameConfig(b, l)
  })
}

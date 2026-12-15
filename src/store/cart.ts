import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { AppliedDeal, LineItem } from '@/data/types'
import { activeDeals, dealKey, orderTotal } from '@/lib/deals'
import type { AddItemArgs, LinePatch, OrderChange } from '@/ai/types'
import type { Order } from '@/services/orderTypes'
import { uid } from '@/lib/id'
import { linesCount, normaliseLine, sameConfig } from '@/lib/pricing'
import { applyPatch, buildLine } from '@/lib/lines'
export { buildLine }

export interface CartSnapshot {
  lines: LineItem[]
  note: string
  editingOrderId?: string
  editingBaseline?: LineItem[]
  editingBaseNote?: string
}

interface CartState extends CartSnapshot {
  aliases: Record<string, string>
  /** Deals the guest said yes to. */
  deals: AppliedDeal[]
  /** Deal offers the guest said no to (dealKey), so they aren't offered again. */
  declinedDeals: string[]
  applyDeal: (deal: AppliedDeal) => void
  declineDeal: (deal: AppliedDeal) => void
  /** Bumps on every change so the tray can animate. */
  version: number
  /** One reference per checkout: a retried send of the same order never makes a second one. */
  orderRef: string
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

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],
      note: '',
      aliases: {},
      version: 0,
      orderRef: uid('ref_'),
      deals: [],
      declinedDeals: [],

      applyDeal: (deal) => {
        // Keep only deals that still fit, then add this one.
        const still = activeDeals(get().lines, get().deals).fits.map((f) => ({ dealId: f.deal.id, lineIds: f.lineIds }))
        set({ deals: [...still, deal], version: get().version + 1 })
      },

      declineDeal: (deal) => set({ declinedDeals: [...new Set([...get().declinedDeals, dealKey(deal.dealId, deal.lineIds)])] }),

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
        // A new quantity is about the whole line ("make it one"): never split the line for it,
        // or the guest keeps the old units alongside the changed ones.
        // "Take one of the two off": a quantity of 0 for some units removes just those units.
        if (units && units < original.qty && patch.quantity === 0) {
          lines[idx] = { ...original, qty: original.qty - units }
          change = { kind: 'removed', line: { ...original, qty: units }, qty: units }
        } else if (units && units < original.qty && patch.quantity == null) {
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
        set({ lines: [], deals: [], note: get().editingOrderId ? get().note : '', version: get().version + 1 })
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
        set({ lines: [], deals: [], declinedDeals: [], note: '', editingOrderId: undefined, editingBaseline: undefined, editingBaseNote: undefined, aliases: {}, version: get().version + 1, orderRef: uid('ref_') }),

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
        deals: s.deals,
        declinedDeals: s.declinedDeals,
        orderRef: s.orderRef,
      }),
    },
  ),
)

export const cartTotal = () => orderTotal(useCart.getState().lines, useCart.getState().deals)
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

// A dev-server hot update re-runs this file and would leave two copies of this saved store, each writing
// over the other's save (the demo page lost chat messages this way). Reload the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())

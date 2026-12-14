import { create } from 'zustand'
import { orderService } from '@/services/remoteOrderService'
import type { Order, OrderDb, StaffCall } from '@/services/orderTypes'

interface OrdersState {
  orders: Order[]
  staffCalls: StaffCall[]
  failNextSubmit: boolean
  /** The first full load from the server has arrived. */
  loaded: boolean
}

const fromDb = (db: OrderDb): OrdersState => ({
  orders: db.orders,
  staffCalls: db.staffCalls,
  failNextSubmit: !!db.failNextSubmit,
  loaded: !!db.loaded,
})

/** Reactive mirror of the order service (synced across tabs). */
export const useOrders = create<OrdersState>(() => fromDb(orderService.read()))

orderService.subscribe((db) => useOrders.setState(fromDb(db)))

export const ACTIVE_STATUSES = ['new', 'preparing', 'ready'] as const

export function ordersForSession(orders: Order[], sessionId: string) {
  return orders.filter((o) => o.sessionId === sessionId).sort((a, b) => b.createdAt - a.createdAt)
}

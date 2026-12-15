import { applyCatalogEvent } from '@/data/catalogSync'
import { ApiHttpError, api } from '@/lib/api'
import { openLiveStream, type LiveStatus } from '@/lib/liveEvents'
import { orderTotal } from '@/lib/deals'
import type { LineItem } from '@/data/types'
import { OrderError, type Order, type OrderDb, type OrderDraft, type OrderService, type OrderStatus, type StaffCall, type StockShortage } from './orderTypes'

// Orders live in the backend database. This keeps a local mirror for the screen
// (guest: this visit's orders; kitchen: the whole board), kept current by live
// events, and sends every change to the server, which checks prices and stock.

type Mode = { kind: 'none' } | { kind: 'guest'; sessionId: string } | { kind: 'staff'; token: string; onUnauthorized: () => void }

const CLEARED_KEY = 'kitchen.clearedAt'

function toOrderError(e: unknown): OrderError {
  if (e instanceof ApiHttpError) {
    if (e.code === 'too_late' || e.code === 'already_cancelled') return new OrderError('too_late', e.message)
    if (e.code === 'out_of_stock') return new OrderError('out_of_stock', e.message, { items: e.details.items as StockShortage[] })
    if (e.code === 'price_changed') return new OrderError('price_changed', e.message, { total: Number(e.details.total) })
    if (e.code === 'unknown_item') return new OrderError('unknown_item', e.message)
    if (e.status === 404) return new OrderError('not_found', e.message)
    if (e.status === 401 || e.status === 403) return new OrderError('unauthorized', e.message)
  }
  return new OrderError('network', (e as Error)?.message ?? 'Network error')
}

/** Lines as the server expects them: no client-side price snapshot. */
const wire = (lines: LineItem[]) => lines.map(({ unitPrice: _u, ...l }) => l)

export class RemoteOrderService implements OrderService {
  private db: OrderDb = { orders: [], staffCalls: [], counter: 0, failNextSubmit: false }
  private listeners = new Set<(db: OrderDb) => void>()
  private mode: Mode = { kind: 'none' }
  private closeStream: (() => void) | null = null
  private poll: number | undefined
  status: LiveStatus = 'offline'
  private statusListeners = new Set<(s: LiveStatus) => void>()

  read() {
    return this.db
  }

  subscribe(listener: (db: OrderDb) => void): () => void {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  onStatus(fn: (s: LiveStatus) => void): () => void {
    this.statusListeners.add(fn)
    return () => void this.statusListeners.delete(fn)
  }

  private setStatusValue(s: LiveStatus) {
    this.status = s
    this.statusListeners.forEach((f) => f(s))
  }

  private emit() {
    this.db = { ...this.db }
    for (const l of this.listeners) l(this.db)
  }

  private visible(o: Order): boolean {
    if (this.mode.kind !== 'staff') return true
    const cleared = Number(localStorage.getItem(CLEARED_KEY)) || 0
    return !(cleared && (o.status === 'completed' || o.status === 'cancelled') && o.updatedAt < cleared)
  }

  private upsert(order: Order) {
    const i = this.db.orders.findIndex((o) => o.id === order.id)
    // Events can arrive out of order: keep the newer copy.
    if (i >= 0 && this.db.orders[i].updatedAt > order.updatedAt) return
    const orders = [...this.db.orders]
    if (i >= 0) orders[i] = order
    else orders.push(order)
    this.db.orders = orders.filter((o) => this.visible(o))
    this.emit()
  }

  private upsertCall(call: StaffCall) {
    const calls = this.db.staffCalls.filter((c) => c.id !== call.id)
    this.db.staffCalls = [...calls, call].sort((a, b) => a.at - b.at)
    this.emit()
  }

  private headers(): Record<string, string> {
    if (this.mode.kind === 'guest') return { 'X-Guest-Session': this.mode.sessionId }
    if (this.mode.kind === 'staff') return { Authorization: `Bearer ${this.mode.token}` }
    return {}
  }

  /** Full reload from the server (on connect, reconnect and when the tab comes back). */
  async refresh(): Promise<void> {
    const m = this.mode
    if (m.kind === 'none') return
    try {
      const data =
        m.kind === 'guest'
          ? await api<{ orders: Order[]; staffCalls: StaffCall[] }>('/api/orders', { session: m.sessionId })
          : await api<{ orders: Order[]; staffCalls: StaffCall[] }>('/api/staff/orders', { token: m.token })
      if (this.mode !== m) return
      this.db.orders = data.orders.filter((o) => this.visible(o))
      this.db.staffCalls = [...data.staffCalls].sort((a, b) => a.at - b.at)
      this.db.loaded = true
      this.emit()
    } catch (e) {
      if (e instanceof ApiHttpError && e.status === 401 && m.kind === 'staff') m.onUnauthorized()
    }
  }

  private connect(mode: Mode, path: string) {
    this.closeStream?.()
    window.clearInterval(this.poll)
    this.mode = mode
    this.db = { orders: [], staffCalls: [], counter: 0, failNextSubmit: this.db.failNextSubmit, loaded: false }
    this.emit()
    if (mode.kind === 'none') return
    this.closeStream = openLiveStream({
      path,
      headers: this.headers(),
      onOpen: () => void this.refresh(),
      onStatus: (s) => this.setStatusValue(s),
      onUnauthorized: () => mode.kind === 'staff' && mode.onUnauthorized(),
      onEvent: (type, data) => {
        const e = data as { order?: Order; call?: StaffCall; version?: number; stock?: Record<string, number | null> }
        if (type === 'order' && e.order) this.upsert(e.order)
        else if (type === 'staff' && e.call) this.upsertCall(e.call)
        else if (type === 'catalog') applyCatalogEvent(e)
      },
    })
    // Safety net if live events are blocked by a proxy: a slow full reload.
    this.poll = window.setInterval(() => {
      if (this.status !== 'live' && document.visibilityState === 'visible') void this.refresh()
    }, 8000)
  }

  /** Guest phone: this visit's orders only. */
  connectGuest(sessionId: string) {
    if (this.mode.kind === 'guest' && this.mode.sessionId === sessionId) return
    this.connect({ kind: 'guest', sessionId }, '/api/events')
  }

  /** Kitchen or presenter: every order (needs the kitchen sign-in). */
  connectStaff(token: string, onUnauthorized: () => void) {
    if (this.mode.kind === 'staff' && this.mode.token === token) return
    this.connect({ kind: 'staff', token, onUnauthorized }, '/api/staff/events')
  }

  disconnect() {
    this.connect({ kind: 'none' }, '')
  }

  private guest(): string {
    if (this.mode.kind !== 'guest') throw new OrderError('network', 'Not connected')
    return this.mode.sessionId
  }

  private token(): string {
    if (this.mode.kind !== 'staff') throw new OrderError('unauthorized', 'Kitchen sign-in needed')
    return this.mode.token
  }

  async submit(draft: OrderDraft): Promise<Order> {
    if (this.db.failNextSubmit) {
      this.db.failNextSubmit = false
      this.emit()
      throw new OrderError('network', 'Network error (demo)')
    }
    try {
      const { order } = await api<{ order: Order }>('/api/orders', {
        session: this.guest(),
        body: {
          table: draft.table,
          sessionId: draft.sessionId,
          lines: wire(draft.lines),
          note: draft.note?.trim() || undefined,
          lang: draft.lang,
          payment: draft.payment ? { method: draft.payment.method } : undefined,
          deals: (draft.deals ?? []).map((d) => ({ dealId: d.dealId, lineIds: d.lineIds })),
          clientRef: draft.clientRef,
          expectedTotal: orderTotal(draft.lines, (draft.deals ?? []).map((d) => ({ dealId: d.dealId, lineIds: d.lineIds }))),
        },
      })
      this.upsert(order)
      return order
    } catch (e) {
      throw toOrderError(e)
    }
  }

  async amend(orderId: string, lines: LineItem[], note?: string): Promise<Order> {
    try {
      const { order } = await api<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}`, { method: 'PATCH', session: this.guest(), body: { lines: wire(lines), note: note?.trim() || undefined } })
      this.upsert(order)
      return order
    } catch (e) {
      throw toOrderError(e)
    }
  }

  async cancel(orderId: string): Promise<Order> {
    try {
      const path = `/api/${this.mode.kind === 'staff' ? 'staff/' : ''}orders/${encodeURIComponent(orderId)}/cancel`
      const { order } = await api<{ order: Order }>(path, this.mode.kind === 'staff' ? { token: this.token(), body: {} } : { session: this.guest(), body: {} })
      this.upsert(order)
      return order
    } catch (e) {
      throw toOrderError(e)
    }
  }

  /** Staff actions update the screen at once, then confirm with the server (and roll back on failure). */
  private staffAction(orderId: string, path: string, body: unknown, optimistic: (o: Order) => Order) {
    const before = this.db.orders.find((o) => o.id === orderId)
    if (before) this.upsert({ ...optimistic(before), updatedAt: Date.now() })
    api<{ order: Order }>(`/api/staff/orders/${encodeURIComponent(orderId)}/${path}`, { token: this.token(), body })
      .then(({ order }) => this.upsert(order))
      .catch((e) => {
        if (e instanceof ApiHttpError && e.status === 401 && this.mode.kind === 'staff') this.mode.onUnauthorized()
        void this.refresh()
        window.dispatchEvent(new CustomEvent('order-action-failed', { detail: (e as Error).message }))
      })
  }

  setStatus(orderId: string, status: OrderStatus) {
    if (status === 'cancelled') return void this.cancel(orderId)
    this.staffAction(orderId, 'status', { status }, (o) => ({
      ...o,
      status,
      statusAt: { ...o.statusAt, [status]: Date.now() },
      amendments: status !== 'new' ? o.amendments.map((a) => ({ ...a, acknowledged: true })) : o.amendments,
    }))
  }

  acknowledgeAmendments(orderId: string) {
    this.staffAction(orderId, 'ack-amendments', {}, (o) => ({ ...o, amendments: o.amendments.map((a) => ({ ...a, acknowledged: true })) }))
  }

  acknowledgeCancel(orderId: string) {
    this.staffAction(orderId, 'ack-cancel', {}, (o) => ({ ...o, cancelAcknowledged: true }))
  }

  toggleChecked(orderId: string, lineId: string) {
    this.staffAction(orderId, 'check', { lineId }, (o) => ({ ...o, checked: o.checked.includes(lineId) ? o.checked.filter((x) => x !== lineId) : [...o.checked, lineId] }))
  }

  async callStaff(table: string, _sessionId?: string, reason?: string): Promise<StaffCall> {
    const { call } = await api<{ call: StaffCall }>('/api/staff-calls', { session: this.guest(), body: { table, reason } })
    this.upsertCall(call)
    return call
  }

  acknowledgeStaff(callId: string) {
    const c = this.db.staffCalls.find((x) => x.id === callId)
    if (c) this.upsertCall({ ...c, acknowledged: true, ackAt: Date.now() })
    api<{ call: StaffCall }>(`/api/staff/calls/${encodeURIComponent(callId)}/ack`, { token: this.token(), body: {} })
      .then(({ call }) => this.upsertCall(call))
      .catch(() => void this.refresh())
  }

  /** Presenter switch: the next order fails to send, to show the error state. */
  setFailNextSubmit(on: boolean) {
    this.db.failNextSubmit = on
    this.emit()
  }

  /** Kitchen "Clear board": hides finished tickets on this screen. Nothing is deleted. */
  reset() {
    localStorage.setItem(CLEARED_KEY, String(Date.now()))
    this.db.orders = this.db.orders.filter((o) => this.visible(o))
    this.db.staffCalls = this.db.staffCalls.filter((c) => !c.acknowledged)
    this.emit()
  }
}

export const orderService = new RemoteOrderService()

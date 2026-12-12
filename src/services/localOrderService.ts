import { uid, sleep } from '@/lib/id'
import { kitchenLine, linesTotal, normaliseLine, round, sameConfig } from '@/lib/pricing'
import type { LineItem } from '@/data/types'
import {
  OrderError,
  type Amendment,
  type AmendmentLine,
  type Order,
  type OrderDb,
  type OrderDraft,
  type OrderService,
  type OrderStatus,
  type StaffCall,
} from './orderTypes'

const KEY = 'mcd.orders.v1'
const CHANNEL = 'mcd-orders'

/** Human-readable kitchen summary of a line, e.g. "2× Big Mac MEAL LARGE". */
export function kitchenSummary(line: LineItem) {
  const k = kitchenLine(line)
  const flags = k.details.filter((d) => d.tone !== 'info').map((d) => d.text)
  return [`${k.qty}× ${k.title}`, ...k.badges, ...flags].join(' · ')
}

function diffForKitchen(before: LineItem[], after: LineItem[]): AmendmentLine[] {
  const out: AmendmentLine[] = []
  const afterById = new Map(after.map((l) => [l.id, l]))
  const beforeById = new Map(before.map((l) => [l.id, l]))
  for (const b of before) {
    const a = afterById.get(b.id)
    if (!a) out.push({ kind: 'removed', text: kitchenSummary(b) })
    else if (!sameConfig(a, b) || a.qty !== b.qty) {
      if (sameConfig(a, b) && a.qty > b.qty) out.push({ kind: 'added', text: kitchenSummary({ ...a, qty: a.qty - b.qty }) })
      else if (sameConfig(a, b) && a.qty < b.qty) out.push({ kind: 'removed', text: kitchenSummary({ ...b, qty: b.qty - a.qty }) })
      else out.push({ kind: 'changed', text: `${kitchenSummary(b)}  →  ${kitchenSummary(a)}` })
    }
  }
  for (const a of after) if (!beforeById.has(a.id)) out.push({ kind: 'added', text: kitchenSummary(a) })
  return out
}

const L = (productId: string, rest: Partial<LineItem> = {}): LineItem =>
  normaliseLine({ id: uid('l_'), productId, qty: 1, mode: 'alacarte', modifiers: [], ...rest })

const STALE_AFTER = 3 * 60 * 60_000

/** Sample tickets make the kitchen look busy in demos; a real LLM prototype starts empty. */
const SAMPLE_TICKETS = import.meta.env.VITE_AI_PROVIDER !== 'openrouter'

function seedOrders(): OrderDb {
  if (!SAMPLE_TICKETS) return { orders: [], staffCalls: [], counter: 100 }
  const now = Date.now()
  const mk = (
    number: string,
    table: string,
    minsAgo: number,
    status: OrderStatus,
    lines: LineItem[],
    extra: Partial<Order> = {},
  ): Order => {
    const createdAt = now - minsAgo * 60_000
    const statusAt: Order['statusAt'] = { new: createdAt }
    if (status !== 'new') statusAt.preparing = createdAt + 60_000
    if (status === 'ready' || status === 'completed') statusAt.ready = createdAt + 5 * 60_000
    if (status === 'completed') statusAt.completed = createdAt + 7 * 60_000
    return {
      id: uid('o_'),
      number,
      table,
      sessionId: 'seed',
      lines,
      total: linesTotal(lines),
      status,
      createdAt,
      updatedAt: createdAt,
      statusAt,
      lang: 'en',
      amendments: [],
      checked: [],
      ...extra,
    }
  }
  return {
    counter: 106,
    staffCalls: [],
    orders: [
      mk('A101', '4', 24, 'completed', [L('big-mac', { mode: 'meal' }), L('apple-pie')]),
      mk('A102', '9', 16, 'completed', [L('nasi-lemak'), L('hot-milo')]),
      mk('A103', '7', 9, 'ready', [L('ayam-goreng', { mode: 'meal', flavour: 'spicy', size: 'L' }), L('sundae', { flavour: 'chocolate' })]),
      mk(
        'A104',
        '15',
        8,
        'preparing',
        [
          L('hm-nuggets', { qty: 2 }),
          L('mcchicken', { mode: 'meal', drinkId: 'iced-lemon-tea', modifiers: ['no-sauce'] }),
          L('corn-cup'),
        ],
        { lang: 'ms', note: 'Kids’ meals first please' },
      ),
      mk('A105', '3', 3, 'new', [L('filet-o-fish', { mode: 'meal', modifiers: ['no-cheese'] }), L('coke', { size: 'L', modifiers: ['less-ice'] })], { lang: 'zh' }),
      mk('A106', '21', 1, 'new', [L('promo-family-box'), L('iced-milo', { qty: 2 })], { lang: 'ta' }),
    ],
  }
}

export class LocalOrderService implements OrderService {
  private channel: BroadcastChannel | null = null
  private listeners = new Set<(db: OrderDb) => void>()
  private cache: OrderDb

  constructor() {
    this.cache = this.load()
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL)
      this.channel.onmessage = () => this.refresh()
    }
    window.addEventListener('storage', (e) => {
      if (e.key === KEY) this.refresh()
    })
  }

  private load(): OrderDb {
    try {
      const raw = localStorage.getItem(KEY)
      if (raw) {
        const db = JSON.parse(raw) as OrderDb
        // A demo opened hours later would show ancient "late" tickets: start a fresh shift.
        const latest = Math.max(0, ...db.orders.map((o) => o.updatedAt))
        if (Date.now() - latest < STALE_AFTER) return db
      }
    } catch {
      /* corrupted — reseed */
    }
    const db = seedOrders()
    localStorage.setItem(KEY, JSON.stringify(db))
    return db
  }

  private refresh() {
    this.cache = this.load()
    this.emit()
  }

  private emit() {
    for (const l of this.listeners) l(this.cache)
  }

  private write(mutator: (db: OrderDb) => void) {
    const db = this.load()
    mutator(db)
    localStorage.setItem(KEY, JSON.stringify(db))
    this.cache = db
    this.channel?.postMessage({ type: 'changed', at: Date.now() })
    this.emit()
  }

  private find(db: OrderDb, id: string) {
    const o = db.orders.find((x) => x.id === id)
    if (!o) throw new OrderError('not_found', 'Order not found')
    return o
  }

  read() {
    return this.cache
  }

  subscribe(listener: (db: OrderDb) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async submit(draft: OrderDraft): Promise<Order> {
    await sleep(700 + Math.random() * 500) // simulated network
    if (this.load().failNextSubmit) {
      this.write((db) => (db.failNextSubmit = false))
      throw new OrderError('network', 'Network error')
    }
    let created!: Order
    this.write((db) => {
      db.counter += 1
      const now = Date.now()
      created = {
        id: uid('o_'),
        number: `A${db.counter}`,
        table: draft.table,
        sessionId: draft.sessionId,
        lines: draft.lines,
        note: draft.note?.trim() || undefined,
        total: round(linesTotal(draft.lines) - (draft.deals ?? []).reduce((n, d) => n + d.saving, 0)),
        status: 'new',
        createdAt: now,
        updatedAt: now,
        statusAt: { new: now },
        lang: draft.lang,
        amendments: [],
        checked: [],
        payment: draft.payment,
        deals: draft.deals?.length ? draft.deals : undefined,
      }
      db.orders.push(created)
    })
    return created
  }

  async amend(orderId: string, lines: LineItem[], note?: string): Promise<Order> {
    await sleep(600 + Math.random() * 400)
    let updated!: Order
    this.write((db) => {
      const o = this.find(db, orderId)
      if (o.status !== 'new') throw new OrderError('too_late', 'Order already in preparation')
      const diff = diffForKitchen(o.lines, lines)
      const noteChanged = (note?.trim() || undefined) !== o.note
      if (noteChanged && note?.trim()) diff.push({ kind: 'changed', text: `Note: “${note.trim()}”` })
      if (diff.length) {
        const amendment: Amendment = { at: Date.now(), lines: diff, acknowledged: false }
        o.amendments.push(amendment)
      }
      o.lines = lines
      o.note = note?.trim() || undefined
      o.total = linesTotal(lines)
      o.updatedAt = Date.now()
      o.checked = o.checked.filter((id) => lines.some((l) => l.id === id))
      updated = { ...o }
    })
    return updated
  }

  async cancel(orderId: string): Promise<Order> {
    await sleep(500 + Math.random() * 300)
    let updated!: Order
    this.write((db) => {
      const o = this.find(db, orderId)
      if (o.status !== 'new') throw new OrderError('too_late', 'Order already in preparation')
      o.status = 'cancelled'
      o.statusAt.cancelled = Date.now()
      o.updatedAt = Date.now()
      o.cancelAcknowledged = false
      updated = { ...o }
    })
    return updated
  }

  setStatus(orderId: string, status: OrderStatus) {
    this.write((db) => {
      const o = this.find(db, orderId)
      o.status = status
      o.statusAt[status] = Date.now()
      o.updatedAt = Date.now()
      // Moving forward implies the kitchen has seen any change notices.
      if (status !== 'new') o.amendments.forEach((a) => (a.acknowledged = true))
    })
  }

  acknowledgeAmendments(orderId: string) {
    this.write((db) => this.find(db, orderId).amendments.forEach((a) => (a.acknowledged = true)))
  }

  acknowledgeCancel(orderId: string) {
    this.write((db) => (this.find(db, orderId).cancelAcknowledged = true))
  }

  toggleChecked(orderId: string, lineId: string) {
    this.write((db) => {
      const o = this.find(db, orderId)
      o.checked = o.checked.includes(lineId) ? o.checked.filter((x) => x !== lineId) : [...o.checked, lineId]
    })
  }

  async callStaff(table: string, sessionId?: string, reason?: string): Promise<StaffCall> {
    await sleep(300)
    const call: StaffCall = { id: uid('s_'), table, sessionId, at: Date.now(), reason, acknowledged: false }
    this.write((db) => db.staffCalls.push(call))
    return call
  }

  acknowledgeStaff(callId: string) {
    this.write((db) => {
      const c = db.staffCalls.find((x) => x.id === callId)
      if (c) {
        c.acknowledged = true
        c.ackAt = Date.now()
      }
    })
  }

  setFailNextSubmit(on: boolean) {
    this.write((db) => (db.failNextSubmit = on))
  }

  reset(seed = true) {
    this.write((db) => {
      const fresh = seed ? seedOrders() : { orders: [], staffCalls: [], counter: 100 }
      db.orders = fresh.orders
      db.staffCalls = fresh.staffCalls
      db.counter = fresh.counter
      db.failNextSubmit = false
    })
  }
}

export const orderService: OrderService = new LocalOrderService()

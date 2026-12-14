import { useEffect, useRef, useState } from 'react'
import { sounds } from '@/lib/sound'
import type { Order, OrderStatus } from '@/services/orderTypes'
import { toast } from '@/store/toasts'

/**
 * Watches the order stream for arrivals, edits and cancellations: the ticket glows,
 * and (optionally) a chime and a notice. Returns when each ticket last changed.
 */
export function useOrderAlerts(
  orders: Order[],
  { sound = false, notices = true, loaded = true }: { sound?: boolean; notices?: boolean; loaded?: boolean } = {},
) {
  const seen = useRef<Map<string, { status: OrderStatus; amendments: number }> | null>(null)
  const [flash, setFlash] = useState<Record<string, number>>({})

  useEffect(() => {
    // Until the board has loaded once (and again after a reconnect resets it), nothing is "new".
    if (!loaded) {
      seen.current = null
      return
    }
    const prev = seen.current
    seen.current = new Map(orders.map((o) => [o.id, { status: o.status, amendments: o.amendments.length }]))
    if (!prev) return // first paint: no alerts for existing orders
    const flashes: string[] = []
    for (const o of orders) {
      const p = prev.get(o.id)
      if (!p) {
        flashes.push(o.id)
        if (sound) sounds.newOrder()
        if (notices) toast({ tone: 'info', text: `New order ${o.number}`, sub: `Table ${o.table} · ${o.lines.reduce((n, l) => n + l.qty, 0)} items`, ttl: 4000 })
      } else if (o.amendments.length > p.amendments) {
        flashes.push(o.id)
        if (sound) sounds.alert()
        if (notices) toast({ tone: 'warning', text: `${o.number} was updated`, sub: `Table ${o.table} — check the ticket`, ttl: 5000 })
      } else if (o.status === 'cancelled' && p.status !== 'cancelled') {
        flashes.push(o.id)
        if (sound) sounds.alert()
        if (notices) toast({ tone: 'error', text: `${o.number} cancelled by guest`, sub: `Table ${o.table} — don’t make it`, ttl: 5000 })
      }
    }
    if (flashes.length) {
      const at = Date.now()
      setFlash((f) => ({ ...f, ...Object.fromEntries(flashes.map((id) => [id, at])) }))
    }
  }, [orders, sound, notices, loaded])

  return flash
}

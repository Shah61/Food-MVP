import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { AnimatePresence } from 'motion/react'
import { cn } from '@/lib/cn'
import type { Order } from '@/services/orderTypes'
import { COLUMN_META, Ticket, type Column } from './Ticket'

export const COLUMNS: Column[] = ['new', 'preparing', 'ready']

/** Where a ticket sits on the board; done and cleared tickets leave it. */
export function columnOf(o: Order): Column | null {
  if (o.status === 'cancelled') return o.cancelAcknowledged ? null : 'new'
  if (o.status === 'completed') return null
  return o.status
}

export function groupByColumn(orders: Order[]) {
  const cols: Record<Column, Order[]> = { new: [], preparing: [], ready: [] }
  for (const o of orders) {
    const c = columnOf(o)
    if (c) cols[c].push(o)
  }
  for (const c of Object.values(cols)) c.sort((a, b) => a.createdAt - b.createdAt)
  return cols
}

/** Three columns need about 44rem; below that the board becomes one list. Measured in rem so Large text counts. */
function useFitsColumns(ref: RefObject<HTMLElement | null>, minRem = 44) {
  const [fits, setFits] = useState(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      setFits(el.clientWidth >= minRem * rem)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, minRem])
  return fits
}

/**
 * New → Preparing → Ready. Columns carry the status, so tickets don't have to shout it.
 * On narrow screens the same tickets form one list, newest work first, each naming its status.
 */
export function KitchenBoard({
  orders,
  flash,
  emptyTitle = 'No orders right now',
  emptyHint = 'New orders from tables appear here the moment guests confirm them.',
  className,
}: {
  orders: Order[]
  flash: Record<string, number>
  emptyTitle?: string
  emptyHint?: string
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const wide = useFitsColumns(ref)
  const byColumn = useMemo(() => groupByColumn(orders), [orders])
  const lane = useMemo(() => [...byColumn.new, ...byColumn.preparing, ...byColumn.ready], [byColumn])

  return (
    <div ref={ref} className={cn('relative flex min-h-0 flex-1 flex-col', className)}>
      {wide ? (
        <div className="grid min-h-0 flex-1 grid-cols-3 gap-4 px-4 pt-4">
          {COLUMNS.map((c) => (
            <section key={c} aria-label={COLUMN_META[c].label} className="flex min-h-0 min-w-0 flex-col">
              <h3 className="flex items-center gap-2 px-1 pb-3 text-[0.78rem] font-semibold uppercase tracking-[0.12em] text-ink-2">
                <span className={cn('size-2 rounded-full', COLUMN_META[c].dot)} aria-hidden />
                {COLUMN_META[c].label}
                <span className="font-mono font-medium tracking-normal text-muted">{byColumn[c].length}</span>
              </h3>
              <div className="no-scrollbar -mx-1.5 grid min-h-0 flex-1 auto-rows-max grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] content-start items-start gap-3 overflow-y-auto px-1.5 pb-5 pt-1">
                <AnimatePresence initial={false} mode="popLayout">
                  {byColumn[c].map((o) => (
                    <Ticket key={o.id} order={o} flashAt={flash[o.id]} />
                  ))}
                </AnimatePresence>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="no-scrollbar grid min-h-0 flex-1 auto-rows-max content-start gap-3 overflow-y-auto p-3 pb-5">
          <AnimatePresence initial={false} mode="popLayout">
            {lane.map((o) => (
              <Ticket key={o.id} order={o} flashAt={flash[o.id]} showStatus />
            ))}
          </AnimatePresence>
        </div>
      )}

      {lane.length === 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center">
          <div className="max-w-[23rem]">
            <p className="font-display text-[1.3rem] font-semibold tracking-tight text-ink">{emptyTitle}</p>
            <p className="mt-1.5 text-[0.95rem] leading-relaxed text-muted">{emptyHint}</p>
          </div>
        </div>
      )}
    </div>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { BellRing, ChefHat, ExternalLink, History, Inbox, RotateCcw, Smartphone, Volume2, VolumeX, X } from 'lucide-react'
import { BrandMark } from '@/components/ui/primitives'
import { Toasts } from '@/components/ui/Toasts'
import { PRODUCT_MAP, RESTAURANT, getProduct } from '@/data/menu'
import { cn } from '@/lib/cn'
import { sounds } from '@/lib/sound'
import { clock, elapsed } from '@/lib/time'
import { useClock } from '@/lib/clock'
import { orderService } from '@/services/localOrderService'
import type { Order, OrderStatus } from '@/services/orderTypes'
import { useOrders } from '@/store/orders'
import { toast } from '@/store/toasts'
import { Ticket } from './Ticket'

type Column = 'new' | 'preparing' | 'ready'

const COLUMNS: { id: Column; label: string; hint: string; dot: string }[] = [
  { id: 'new', label: 'New', hint: 'Tap Start when you begin', dot: 'bg-red' },
  { id: 'preparing', label: 'Preparing', hint: 'Tap items to tick them off', dot: 'bg-gold' },
  { id: 'ready', label: 'Ready', hint: 'Waiting for pickup / serving', dot: 'bg-green' },
]


function columnOf(o: Order): Column | null {
  if (o.status === 'cancelled') return o.cancelAcknowledged ? null : 'new'
  if (o.status === 'completed') return null
  return o.status
}

// Live time labels subscribe to the clock themselves, so the board (and every
// ticket on it) only re-renders when orders actually change.
function Since({ at }: { at: number }) {
  const now = useClock()
  return <>{elapsed(now - at)}</>
}
function WallClock() {
  return <>{clock(useClock())}</>
}

/** Watches the order stream for arrivals, edits and cancellations → flash + chime. */
function useAlerts(orders: Order[], staffCount: number, soundOn: boolean) {
  const seen = useRef<Map<string, { status: OrderStatus; amendments: number }> | null>(null)
  const staffSeen = useRef(staffCount)
  const [flash, setFlash] = useState<Record<string, number>>({})

  useEffect(() => {
    const prev = seen.current
    const next = new Map(orders.map((o) => [o.id, { status: o.status, amendments: o.amendments.length }]))
    seen.current = next
    if (!prev) return // first paint: no alerts for existing orders
    const flashes: string[] = []
    for (const o of orders) {
      const p = prev.get(o.id)
      if (!p) {
        flashes.push(o.id)
        if (soundOn) sounds.newOrder()
        toast({ tone: 'info', text: `New order ${o.number}`, sub: `Table ${o.table} · ${o.lines.reduce((n, l) => n + l.qty, 0)} items`, ttl: 4000 })
      } else if (o.amendments.length > p.amendments) {
        flashes.push(o.id)
        if (soundOn) sounds.alert()
        toast({ tone: 'warning', text: `${o.number} was modified`, sub: `Table ${o.table} — check the ticket`, ttl: 5000 })
      } else if (o.status === 'cancelled' && p.status !== 'cancelled') {
        flashes.push(o.id)
        if (soundOn) sounds.alert()
        toast({ tone: 'error', text: `${o.number} cancelled by guest`, sub: `Table ${o.table} — don’t make it`, ttl: 5000 })
      }
    }
    if (flashes.length) {
      const at = Date.now()
      setFlash((f) => ({ ...f, ...Object.fromEntries(flashes.map((id) => [id, at])) }))
    }
  }, [orders, soundOn])

  useEffect(() => {
    if (staffCount > staffSeen.current && soundOn) sounds.alert()
    staffSeen.current = staffCount
  }, [staffCount, soundOn])

  return flash
}

/** "All day" — how many of each item are still to make across open tickets. */
function allDay(orders: Order[]) {
  const counts = new Map<string, number>()
  const bump = (id: string, n: number) => counts.set(id, (counts.get(id) ?? 0) + n)
  for (const o of orders) {
    if (o.status !== 'new' && o.status !== 'preparing') continue
    for (const l of o.lines) {
      if (o.checked.includes(l.id)) continue
      const p = getProduct(l.productId)
      bump(l.productId, l.qty)
      if (l.mode === 'meal' && p.meal) {
        bump(l.sideId ?? p.meal.defaultSide, l.qty)
        bump(l.drinkId ?? p.meal.defaultDrink, l.qty)
      }
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])
}

export function KitchenApp() {
  const [params] = useSearchParams()
  const embed = params.get('embed') === '1'
  const orders = useOrders((s) => s.orders)
  const staffCalls = useOrders((s) => s.staffCalls)
  const [soundOn, setSoundOn] = useState(false)
  const [tab, setTab] = useState<Column>('new')
  const [showDone, setShowDone] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  const openCalls = staffCalls.filter((c) => !c.acknowledged)
  const flash = useAlerts(orders, staffCalls.length, soundOn)

  // Embedded in the presenter view (narrow, tabbed): follow the ticket that just changed.
  const mountedAt = useRef(Date.now())
  const latest = orders.reduce<Order | null>((a, o) => (!a || o.updatedAt > a.updatedAt ? o : a), null)
  useEffect(() => {
    if (!embed || !latest || latest.updatedAt < mountedAt.current) return
    const col = columnOf(latest)
    if (!col) return
    setTab(col)
    const id = latest.id
    setTimeout(() => document.querySelector(`[data-order="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 350)
  }, [embed, latest?.id, latest?.updatedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.documentElement.lang = 'en'
    document.documentElement.removeAttribute('data-text')
    document.title = 'Kitchen · Order by Chat (Demo)'
  }, [])

  const byColumn = useMemo(() => {
    const cols: Record<Column, Order[]> = { new: [], preparing: [], ready: [] }
    for (const o of orders) {
      const c = columnOf(o)
      if (c) cols[c].push(o)
    }
    for (const c of Object.values(cols)) c.sort((a, b) => a.createdAt - b.createdAt)
    return cols
  }, [orders])

  const done = useMemo(
    () => orders.filter((o) => columnOf(o) === null).sort((a, b) => b.updatedAt - a.updatedAt),
    [orders],
  )
  const counts = useMemo(() => allDay(orders), [orders])
  const open = [...byColumn.new, ...byColumn.preparing].filter((o) => o.status !== 'cancelled')
  const oldest = open.length ? Math.min(...open.map((o) => o.createdAt)) : null

  return (
    <div className="flex h-dvh flex-col bg-board text-white">
      {/* Top bar */}
      <header className="flex shrink-0 items-center gap-3 border-b border-board-line bg-board-2 px-4 py-2.5 max-sm:gap-2 max-sm:px-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red text-gold">
          <BrandMark className="size-6" />
        </span>
        <div className="min-w-0 leading-tight">
          <p className="font-display text-[1.1rem] font-bold">Kitchen</p>
          <p className="truncate text-[0.78rem] font-medium text-white/55">{RESTAURANT.branch} · Order by Chat</p>
        </div>

        <div className="ml-3 hidden items-center gap-1.5 md:flex">
          {COLUMNS.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-board-3 px-3 py-1.5 text-[0.85rem] font-bold">
              <span className={cn('size-2 rounded-full', c.dot)} />
              {byColumn[c.id].filter((o) => o.status !== 'cancelled').length} {c.label}
            </span>
          ))}
          {oldest && (
            <span className="ml-1 hidden whitespace-nowrap text-[0.82rem] font-semibold text-white/55 xl:inline">
              Oldest open <span className="font-mono text-white"><Since at={oldest} /></span>
            </span>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <span className="mr-1 hidden whitespace-nowrap font-mono text-[1.15rem] font-bold tabular-nums text-white/85 lg:block"><WallClock /></span>
          <button
            type="button"
            onClick={() => {
              if (!soundOn) {
                sounds.unlock()
                sounds.pop()
              }
              setSoundOn(!soundOn)
            }}
            className={cn(
              'inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[0.85rem] font-bold transition',
              soundOn ? 'bg-board-3 text-white' : 'bg-gold text-ink',
            )}
          >
            {soundOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            <span className="whitespace-nowrap max-lg:hidden">{soundOn ? 'Sound on' : 'Turn on sound'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowDone(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-board-3 px-3 text-[0.85rem] font-bold"
          >
            <History className="size-4" />
            <span className="max-sm:hidden">Done</span> {done.length}
          </button>
          {!embed && (
            <a
              href="/table/12"
              target="_blank"
              rel="noreferrer"
              className="hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-board-3 px-3 text-[0.85rem] font-bold xl:inline-flex"
            >
              <Smartphone className="size-4" /> Table 12 <ExternalLink className="size-3.5 opacity-60" />
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true)
                setTimeout(() => setConfirmReset(false), 2500)
                if (window.matchMedia('(max-width: 1279px)').matches) toast({ tone: 'warning', text: 'Tap reset again to clear all demo orders' })
                return
              }
              orderService.reset(true)
              setConfirmReset(false)
              toast({ tone: 'info', text: 'Demo orders reset' })
            }}
            className={cn(
              'inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[0.85rem] font-bold transition',
              confirmReset ? 'bg-red text-white' : 'bg-board-3 text-white/70',
            )}
            title="Reset demo orders"
          >
            <RotateCcw className="size-4" />
            <span className="max-xl:hidden">{confirmReset ? 'Tap again to reset' : 'Reset'}</span>
          </button>
        </div>
      </header>

      {/* Staff calls */}
      <AnimatePresence initial={false}>
        {openCalls.map((c) => (
          <motion.div
            key={c.id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="shrink-0 overflow-hidden bg-red"
          >
            <div className="flex items-center gap-3 px-4 py-2.5">
              <span className="relative grid size-9 place-items-center">
                <span className="absolute inset-0 animate-pulse-ring rounded-full bg-white/40" />
                <BellRing className="relative size-5" />
              </span>
              <p className="flex-1 text-[1.05rem] font-bold">
                Table {c.table} is asking for a staff member
                {c.reason && <span className="font-medium text-white/80"> — {c.reason}</span>}
                <span className="ml-2 font-mono text-[0.9rem] text-white/75"><Since at={c.at} /></span>
              </p>
              <button
                type="button"
                onClick={() => orderService.acknowledgeStaff(c.id)}
                className="min-h-10 rounded-full bg-white px-4 text-[0.92rem] font-extrabold text-red"
              >
                On my way
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Mobile tabs */}
      <div className="flex shrink-0 gap-1.5 border-b border-board-line p-2 md:hidden" role="tablist">
        {COLUMNS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={tab === c.id}
            onClick={() => setTab(c.id)}
            className={cn(
              'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl text-[0.95rem] font-bold',
              tab === c.id ? 'bg-white text-ink' : 'bg-board-3 text-white/75',
            )}
          >
            <span className={cn('size-2 rounded-full', c.dot)} />
            {c.label}
            <span className="font-mono">{byColumn[c.id].length}</span>
          </button>
        ))}
      </div>

      {/* Board */}
      <main className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-3">
        {COLUMNS.map((c) => (
          <section
            key={c.id}
            className={cn('min-h-0 flex-col border-board-line md:flex md:border-r last:md:border-r-0', tab === c.id ? 'flex' : 'hidden')}
            aria-label={c.label}
          >
            <div className="hidden shrink-0 items-baseline gap-2 px-4 pb-2 pt-3 md:flex">
              <span className={cn('size-2.5 rounded-full', c.dot)} />
              <h2 className="font-display text-[1.2rem] font-bold">{c.label}</h2>
              <span className="font-mono text-[1.05rem] font-bold text-white/60">{byColumn[c.id].length}</span>
              <span className="ml-auto text-[0.78rem] text-white/40">{c.hint}</span>
            </div>
            <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] content-start items-start gap-3 overflow-y-auto px-3 pb-6 pt-1 md:px-3.5">
              <AnimatePresence initial={false} mode="popLayout">
                {byColumn[c.id].map((o) => (
                  <Ticket key={o.id} order={o} flashAt={flash[o.id]} />
                ))}
              </AnimatePresence>
              {byColumn[c.id].length === 0 && (
                <div className="col-span-full grid place-items-center rounded-2xl border-2 border-dashed border-board-line px-6 py-12 text-center text-white/40">
                  {c.id === 'new' ? <Inbox className="mb-2 size-8" /> : <ChefHat className="mb-2 size-8" />}
                  <p className="font-semibold">{c.id === 'new' ? 'No new orders' : c.id === 'preparing' ? 'Nothing cooking' : 'Nothing waiting'}</p>
                  {c.id === 'new' && <p className="mt-1 text-[0.85rem]">Orders from tables appear here instantly.</p>}
                </div>
              )}
            </div>
          </section>
        ))}
      </main>

      {/* All-day strip */}
      <footer className="flex shrink-0 items-center gap-3 border-t border-board-line bg-board-2 px-4 py-2">
        <span className="shrink-0 text-[0.75rem] font-extrabold uppercase tracking-[0.14em] text-white/45">All day</span>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {counts.length === 0 && <span className="text-[0.88rem] text-white/40">Nothing to make</span>}
          {counts.map(([id, n]) => (
            <span key={id} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-board-3 py-1 pl-1 pr-2.5 text-[0.88rem] font-semibold">
              <span className="grid h-6 min-w-6 place-items-center rounded-md bg-white px-1 font-mono text-[0.85rem] font-extrabold text-ink">{n}</span>
              {PRODUCT_MAP[id]?.name ?? id}
            </span>
          ))}
        </div>
      </footer>

      {/* Completed drawer */}
      <AnimatePresence>
        {showDone && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div className="absolute inset-0 bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowDone(false)} />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 32, stiffness: 320 }}
              className="relative flex h-full w-full max-w-sm flex-col bg-board-2"
            >
              <div className="flex items-center justify-between border-b border-board-line px-4 py-3">
                <h2 className="font-display text-[1.2rem] font-bold">Completed today</h2>
                <button type="button" onClick={() => setShowDone(false)} aria-label="Close" className="grid size-10 place-items-center rounded-full bg-board-3">
                  <X className="size-5" />
                </button>
              </div>
              <ul className="flex-1 space-y-2 overflow-y-auto p-3">
                {done.length === 0 && <li className="p-6 text-center text-white/45">Nothing completed yet.</li>}
                {done.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 rounded-xl bg-board-3 p-3">
                    <span className="font-mono text-[1.1rem] font-bold">{o.number}</span>
                    <span className="rounded-md bg-ink px-1.5 py-0.5 text-[0.82rem] font-bold text-gold">T{o.table}</span>
                    <span className="min-w-0 flex-1 truncate text-[0.85rem] text-white/60">
                      {o.status === 'cancelled' ? 'Cancelled' : `${o.lines.reduce((n, l) => n + l.qty, 0)} items`} · {clock(o.updatedAt)}
                    </span>
                    {o.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => orderService.setStatus(o.id, 'ready')}
                        className="min-h-9 rounded-full bg-white/10 px-3 text-[0.8rem] font-bold"
                      >
                        Recall
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <Toasts dark />
    </div>
  )
}

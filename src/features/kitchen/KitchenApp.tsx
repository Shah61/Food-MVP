import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { ExternalLink, History, RotateCcw, Volume2, VolumeX, X } from 'lucide-react'
import { BrandMark } from '@/components/ui/primitives'
import { Toasts } from '@/components/ui/Toasts'
import { PRODUCT_MAP, RESTAURANT, getProduct } from '@/data/menu'
import { cn } from '@/lib/cn'
import { sounds } from '@/lib/sound'
import { clock, elapsed } from '@/lib/time'
import { useClock } from '@/lib/clock'
import { orderService } from '@/services/remoteOrderService'
import type { Order } from '@/services/orderTypes'
import { useOrders } from '@/store/orders'
import { toast } from '@/store/toasts'
import { useOrderAlerts } from './alerts'
import { KitchenGate } from './KitchenGate'
import { useCatalogVersion } from '@/data/catalogSync'
import { COLUMNS, KitchenBoard, columnOf, groupByColumn } from './KitchenBoard'
import { COLUMN_META } from './Ticket'
import { StaffCalls } from './StaffCalls'
import { ScrollRow } from '@/components/ui/ScrollRow'

// Live time labels subscribe to the clock themselves, so the board (and every
// ticket on it) only re-renders when orders actually change.
function Since({ at }: { at: number }) {
  const now = useClock()
  return <>{elapsed(now - at)}</>
}
function WallClock() {
  return <>{clock(useClock())}</>
}

/** "All day": how many of each item are still to make across open tickets. */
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

const quiet = 'inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[0.88rem] font-semibold text-ink-2 transition hover:bg-sand-200'

/** The full kitchen display for a working shift. The live demo shows a calmer cut of the same board. */
export function KitchenApp() {
  return (
    <KitchenGate>
      <KitchenBoardScreen />
    </KitchenGate>
  )
}

function KitchenBoardScreen() {
  useCatalogVersion()
  const [params] = useSearchParams()
  const embed = params.get('embed') === '1'
  const orders = useOrders((s) => s.orders)
  const staffCalls = useOrders((s) => s.staffCalls)
  const loaded = useOrders((s) => s.loaded)
  const [soundOn, setSoundOn] = useState(false)
  const [showDone, setShowDone] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  const openCalls = staffCalls.filter((c) => !c.acknowledged)
  const flash = useOrderAlerts(orders, { sound: soundOn, loaded })
  const callCount = useRef(staffCalls.length)
  useEffect(() => {
    if (!loaded) {
      callCount.current = Infinity // calls that are already waiting when the board loads don't ring
      return
    }
    if (staffCalls.length > callCount.current && soundOn) sounds.alert()
    callCount.current = staffCalls.length
  }, [staffCalls.length, soundOn, loaded])

  useEffect(() => {
    document.documentElement.lang = 'en'
    document.documentElement.removeAttribute('data-text')
    document.title = `Kitchen · ${RESTAURANT.name}`
  }, [])

  const byColumn = useMemo(() => groupByColumn(orders), [orders])
  const done = useMemo(() => orders.filter((o) => columnOf(o) === null).sort((a, b) => b.updatedAt - a.updatedAt), [orders])
  const counts = useMemo(() => allDay(orders), [orders])
  const open = [...byColumn.new, ...byColumn.preparing].filter((o) => o.status !== 'cancelled')
  const oldest = open.length ? Math.min(...open.map((o) => o.createdAt)) : null

  return (
    <div className="flex h-dvh flex-col bg-sand-200 text-ink">
      <header className="flex shrink-0 items-center gap-3 border-b border-sand-300 bg-sand-50 px-4 py-2.5 max-sm:gap-2 max-sm:px-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-red text-gold">
          <BrandMark className="size-6" />
        </span>
        <div className="min-w-0 leading-tight">
          <p className="font-display text-[1.1rem] font-bold tracking-tight">Kitchen</p>
          <p className="truncate text-[0.8rem] text-muted">{RESTAURANT.branch}</p>
        </div>

        <div className="ml-4 hidden items-center gap-4 md:flex">
          {COLUMNS.map((c) => (
            <span key={c} className="inline-flex items-center gap-1.5 whitespace-nowrap text-[0.9rem] text-ink-2">
              <span className={cn('size-2 rounded-full', COLUMN_META[c].dot)} />
              <span className="font-mono font-semibold text-ink">{byColumn[c].filter((o) => o.status !== 'cancelled').length}</span>
              {COLUMN_META[c].label.toLowerCase()}
            </span>
          ))}
          {oldest && (
            <span className="hidden whitespace-nowrap text-[0.85rem] text-muted xl:inline">
              Oldest open <span className="font-mono text-ink"><Since at={oldest} /></span>
            </span>
          )}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <span className="mr-2 hidden whitespace-nowrap font-mono text-[1.05rem] font-semibold tabular-nums text-ink lg:block">
            <WallClock />
          </span>
          <button
            type="button"
            onClick={() => {
              if (!soundOn) {
                sounds.unlock()
                sounds.pop()
              }
              setSoundOn(!soundOn)
            }}
            aria-pressed={soundOn}
            className={cn(quiet, !soundOn && 'text-muted')}
          >
            {soundOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            <span className="max-lg:hidden">{soundOn ? 'Sound on' : 'Sound off'}</span>
          </button>
          <button type="button" onClick={() => setShowDone(true)} className={quiet}>
            <History className="size-4" />
            <span className="max-sm:hidden">Completed</span>
            <span className="font-mono text-muted">{done.length}</span>
          </button>
          {!embed && (
            <a href="/table/12" target="_blank" rel="noreferrer" className={cn(quiet.replace('inline-flex', 'hidden xl:inline-flex'))}>
              Table 12 <ExternalLink className="size-3.5 opacity-60" />
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true)
                setTimeout(() => setConfirmReset(false), 2500)
                if (window.matchMedia('(max-width: 1279px)').matches) toast({ tone: 'warning', text: 'Tap again to clear finished tickets' })
                return
              }
              orderService.reset()
              setConfirmReset(false)
              toast({ tone: 'info', text: 'Finished tickets cleared from this screen' })
            }}
            className={cn(quiet, confirmReset && 'bg-red text-white hover:bg-red-dark')}
            title="Clear finished tickets from this screen (orders stay in the admin)"
          >
            <RotateCcw className="size-4" />
            <span className="max-xl:hidden">{confirmReset ? 'Tap again to clear' : 'Clear board'}</span>
          </button>
        </div>
      </header>

      <StaffCalls calls={openCalls} />

      <KitchenBoard orders={orders} flash={flash} />

      {/* All day: what's still to make, across every open ticket */}
      <footer className="flex shrink-0 items-center gap-4 border-t border-sand-300 bg-sand-50 px-4 py-2.5">
        <span className="shrink-0 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-muted">All day</span>
        <ScrollRow outerClassName="min-w-0" className="no-scrollbar flex gap-4 overflow-x-auto">
          {counts.length === 0 && <span className="text-[0.88rem] text-muted">Nothing to make</span>}
          {counts.map(([id, n]) => (
            <span key={id} className="inline-flex shrink-0 items-baseline gap-1.5 text-[0.9rem] text-ink-2">
              <span className="font-mono font-bold text-ink">{n}</span>
              {PRODUCT_MAP[id]?.name ?? id}
            </span>
          ))}
        </ScrollRow>
      </footer>

      {/* Completed today */}
      <AnimatePresence>
        {showDone && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div className="absolute inset-0 bg-ink/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowDone(false)} />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 34, stiffness: 340 }}
              className="relative flex h-full w-full max-w-sm flex-col border-l border-sand-300 bg-sand-50"
              role="dialog"
              aria-label="Completed today"
            >
              <div className="flex items-center justify-between border-b border-sand-300 px-4 py-3">
                <h2 className="font-display text-[1.2rem] font-bold tracking-tight">Completed today</h2>
                <button type="button" onClick={() => setShowDone(false)} aria-label="Close" className="grid size-10 place-items-center rounded-full hover:bg-sand-200">
                  <X className="size-5" />
                </button>
              </div>
              <ul className="flex-1 divide-y divide-sand-300 overflow-y-auto">
                {done.length === 0 && <li className="p-6 text-center text-muted">Nothing completed yet.</li>}
                {done.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="font-mono text-[1.05rem] font-bold">{o.number}</span>
                    <span className="text-[0.9rem] font-semibold text-ink-2">Table {o.table}</span>
                    <span className="min-w-0 flex-1 truncate text-right text-[0.85rem] text-muted">
                      {o.status === 'cancelled' ? 'Cancelled' : `${o.lines.reduce((n, l) => n + l.qty, 0)} items`} · {clock(o.updatedAt)}
                    </span>
                    {o.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => orderService.setStatus(o.id, 'ready')}
                        className="min-h-9 rounded-full border border-sand-400 px-3 text-[0.82rem] font-semibold hover:bg-sand-200"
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

      <Toasts />
    </div>
  )
}

import { memo, useEffect, useRef, type Ref } from 'react'
import { motion } from 'motion/react'
import { Check, Minus, Plus, RefreshCw, Undo2 } from 'lucide-react'
import { LANG_META } from '@/i18n/strings'
import { cn } from '@/lib/cn'
import { kitchenLine } from '@/lib/pricing'
import { clock, elapsed } from '@/lib/time'
import { useClock } from '@/lib/clock'
import { orderService } from '@/services/remoteOrderService'
import type { Order, OrderStatus, PayMethod } from '@/services/orderTypes'

const MIN = 60_000

/** Ticket age → urgency. Matches common QSR targets (under 5 min fine, 8+ late). */
export function ageTone(ms: number) {
  if (ms >= 8 * MIN) return 'late'
  if (ms >= 5 * MIN) return 'warn'
  return 'ok'
}

export type Column = 'new' | 'preparing' | 'ready'

/** Status colour is the only colour a ticket carries by default. */
export const COLUMN_META: Record<Column, { label: string; dot: string }> = {
  new: { label: 'New', dot: 'bg-red' },
  preparing: { label: 'Preparing', dot: 'bg-gold-deep' },
  ready: { label: 'Ready', dot: 'bg-green' },
}

const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string; cls: string }>> = {
  new: { to: 'preparing', label: 'Start preparing', cls: 'bg-ink text-paper hover:bg-ink-2' },
  preparing: { to: 'ready', label: 'Mark ready', cls: 'bg-green text-white hover:brightness-110' },
  ready: { to: 'completed', label: 'Mark served', cls: 'border border-ink/70 text-ink hover:bg-sand-200' },
}
const PREV: Partial<Record<OrderStatus, OrderStatus>> = { preparing: 'new', ready: 'preparing' }

const PAY: Record<PayMethod, string> = { duitnow: 'DuitNow', card: 'Card', ewallet: 'e-wallet' }

const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()
const BADGE: Record<string, string> = { MEAL: 'Meal', 'HAPPY MEAL': 'Happy Meal', LARGE: 'Large', MED: 'Medium' }
const MEAL_PART = /^(Drink|Side): /

/** The only part of a ticket that changes every second. */
function TicketAge({ order }: { order: Order }) {
  const now = useClock()
  if (order.status === 'cancelled') return null
  const ready = order.status === 'ready'
  const from = ready ? (order.statusAt.ready ?? order.updatedAt) : order.createdAt
  const tone = ready ? 'ok' : ageTone(now - order.createdAt)
  return (
    <span
      className={cn(
        'shrink-0 font-mono text-[0.95rem] tabular-nums leading-none transition-colors duration-500',
        tone === 'ok' && 'text-muted',
        tone === 'warn' && 'font-semibold text-amber',
        tone === 'late' && 'font-bold text-red',
      )}
      title={ready ? `Ready since ${clock(from)}` : `Received ${clock(from)}`}
    >
      {elapsed(now - from)}
    </span>
  )
}

const FLASH_KEYFRAMES: Keyframe[] = [
  { boxShadow: '0 0 0 0 rgb(227 160 8 / 0)' },
  { boxShadow: '0 0 0 5px rgb(227 160 8 / 0.55)' },
  { boxShadow: '0 0 0 0 rgb(227 160 8 / 0)' },
]

/**
 * One order, read top to bottom: who it's for, what to make, what's different, what to do next.
 * Memoised: a ticket re-renders only when its order changes, not on every clock tick.
 * `flashAt` is when the ticket last changed (new, edited, cancelled); it glows briefly then.
 */
export const Ticket = memo(function Ticket({
  order,
  flashAt,
  showStatus,
  ref: outerRef,
}: {
  order: Order
  flashAt?: number
  /** In a single list (no columns) the ticket names its own status. */
  showStatus?: boolean
  ref?: Ref<HTMLElement>
}) {
  const cancelled = order.status === 'cancelled'
  const pending = order.amendments.filter((a) => !a.acknowledged)
  const self = useRef<HTMLElement | null>(null)
  const setRef = (el: HTMLElement | null) => {
    self.current = el
    if (typeof outerRef === 'function') outerRef(el)
    else if (outerRef) outerRef.current = el
  }
  useEffect(() => {
    if (!flashAt || Date.now() - flashAt > 4000 || !self.current?.animate) return
    const anim = self.current.animate(FLASH_KEYFRAMES, { duration: 1100, iterations: 2, easing: 'ease-in-out' })
    return () => anim.cancel()
  }, [flashAt])
  const next = NEXT[order.status]
  const prev = PREV[order.status]
  const allChecked = order.lines.length > 0 && order.lines.every((l) => order.checked.includes(l.id))
  const column = (cancelled ? null : order.status) as Column | null

  // Lowest priority: everything a cook doesn't need to make the food.
  const meta = [
    ...(order.deals ?? []).map((d) => d.name),
    order.payment ? `Paid · ${PAY[order.payment.method]}` : null,
    order.lang !== 'en' ? LANG_META[order.lang].native : null,
  ].filter(Boolean)

  return (
    <motion.article
      ref={setRef}
      layout
      layoutId={order.id}
      initial={{ opacity: 0, x: -14 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', damping: 32, stiffness: 340 }}
      className={cn(
        '@container relative overflow-hidden rounded-[14px] border bg-sand-50 text-ink',
        cancelled ? 'border-red/35' : 'border-sand-300',
      )}
      aria-label={`Order ${order.number}, table ${order.table}${cancelled ? ', cancelled' : ''}`}
      data-order={order.id}
    >
      {/* Who it's for */}
      <header className="flex items-baseline gap-2.5 px-4 pb-3 pt-3.5">
        <span className={cn('font-mono text-[1.4rem] font-bold leading-none tracking-tight', cancelled && 'text-muted line-through decoration-2')}>
          {order.number}
        </span>
        <span className="truncate text-[1rem] font-semibold leading-none text-ink-2">Table {order.table}</span>
        <span className="ml-auto flex shrink-0 items-baseline gap-2.5">
          {showStatus && column && (
            <span className="inline-flex items-center gap-1.5 text-[0.8rem] font-semibold text-ink-2">
              <span className={cn('size-2 -translate-y-px rounded-full', COLUMN_META[column].dot)} />
              {COLUMN_META[column].label}
            </span>
          )}
          {cancelled ? <span className="text-[0.78rem] font-bold uppercase tracking-[0.08em] text-red">Cancelled</span> : <TicketAge order={order} />}
        </span>
      </header>

      {cancelled && (
        <p className="mx-3 mb-2.5 rounded-[10px] bg-red-soft px-3 py-2 text-[0.9rem] font-semibold text-red">The guest cancelled. Don’t make it.</p>
      )}

      {/* What changed since the kitchen first saw it */}
      {pending.length > 0 && !cancelled && (
        <div className="mx-3 mb-2.5 rounded-[10px] bg-amber-soft py-2 pl-3 pr-1.5" data-ticket-update>
          <div className="flex items-center gap-2">
            <p className="flex-1 text-[0.78rem] font-bold uppercase tracking-[0.08em] text-amber">Updated by guest</p>
            <button
              type="button"
              onClick={() => orderService.acknowledgeAmendments(order.id)}
              className="min-h-9 rounded-full px-3 text-[0.85rem] font-semibold text-ink hover:bg-white/70"
            >
              Got it
            </button>
          </div>
          <ul className="space-y-0.5 pr-1.5 text-[0.92rem] font-medium leading-snug">
            {pending.flatMap((a) => a.lines).map((l, i) => (
              <li key={i} className="flex gap-2">
                <span
                  className={cn('mt-[0.2em] grid w-3.5 shrink-0 place-items-start', l.kind === 'added' ? 'text-green' : l.kind === 'removed' ? 'text-red' : 'text-amber')}
                  aria-hidden
                >
                  {l.kind === 'added' ? <Plus className="size-3.5" strokeWidth={3} /> : l.kind === 'removed' ? <Minus className="size-3.5" strokeWidth={3} /> : <RefreshCw className="size-3" strokeWidth={3} />}
                </span>
                <span className={cn(l.kind === 'removed' && 'text-muted line-through')}>{l.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* What to make */}
      <ul className="border-t border-sand-300">
        {order.lines.map((line) => {
          const k = kitchenLine(line)
          const done = order.checked.includes(line.id)
          const canTick = !cancelled && order.status === 'preparing'
          const contents = k.details.filter((d) => d.tone === 'info' && !MEAL_PART.test(d.text))
          const flags = k.details.filter((d) => d.tone === 'remove' || d.tone === 'extra')
          // One quiet line for size and meal parts; anything the guest changed is set in ink.
          const parts = [
            ...k.badges.map((b) => ({ text: BADGE[b] ?? titleCase(b), strong: b === 'LARGE' })),
            ...k.details.filter((d) => MEAL_PART.test(d.text)).map((d) => ({ text: d.text.replace(MEAL_PART, ''), strong: d.tone === 'swap' })),
          ]
          return (
            <li key={line.id} className="border-b border-sand-300/70 last:border-b-0">
              <button
                type="button"
                disabled={!canTick}
                onClick={() => orderService.toggleChecked(order.id, line.id)}
                aria-pressed={canTick ? done : undefined}
                className={cn('grid w-full grid-cols-[2.4rem_minmax(0,1fr)] gap-x-1.5 px-4 py-2.5 text-left', canTick ? 'hover:bg-sand-100' : 'cursor-default')}
              >
                <span
                  className={cn(
                    'font-mono text-[1.12rem] leading-6 tabular-nums',
                    done ? 'text-green' : cancelled ? 'text-faint' : k.qty > 1 ? 'font-bold text-ink' : 'text-muted',
                  )}
                >
                  {done ? <Check className="mt-0.5 size-5" strokeWidth={3} aria-label="Done" /> : `${k.qty}×`}
                </span>
                <span className={cn('min-w-0', (done || cancelled) && 'text-muted')}>
                  <span className={cn('block text-[1.02rem] font-semibold leading-6', (done || cancelled) && 'line-through decoration-1')}>{k.title}</span>
                  {parts.length > 0 && (
                    <span className="block text-[0.88rem] leading-snug text-muted">
                      {parts.map((p, i) => (
                        <span key={i}>
                          {i > 0 && ' · '}
                          <span className={cn(p.strong && !cancelled && 'font-semibold text-ink')}>{p.text}</span>
                        </span>
                      ))}
                    </span>
                  )}
                  {contents.map((d, i) => (
                    <span key={i} className="block text-[0.88rem] leading-snug text-muted">
                      {d.text}
                    </span>
                  ))}
                  {flags.map((d, i) => (
                    <span
                      key={i}
                      className={cn(
                        'block text-[0.86rem] font-bold uppercase leading-snug tracking-[0.04em]',
                        cancelled ? 'text-faint' : d.tone === 'remove' ? 'text-red' : 'text-ink',
                      )}
                    >
                      {d.text}
                    </span>
                  ))}
                  {k.note && <span className="block text-[0.9rem] font-semibold italic leading-snug text-red">“{k.note}”</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {order.note && (
        <p className="mx-4 mt-2.5 text-[0.95rem] font-semibold leading-snug text-red">
          <span className="mr-1.5 text-[0.7rem] font-bold uppercase tracking-[0.12em]">Note</span>“{order.note}”
        </p>
      )}

      {meta.length > 0 && <p className="mx-4 mt-2 text-[0.78rem] leading-snug text-muted">{meta.join(' · ')}</p>}

      {/* What to do next */}
      <footer className="flex gap-2 p-3">
        {cancelled ? (
          <button
            type="button"
            onClick={() => orderService.acknowledgeCancel(order.id)}
            className="min-h-11 flex-1 rounded-[10px] border border-red/40 text-[0.95rem] font-semibold text-red transition hover:bg-red-soft"
          >
            Clear ticket
          </button>
        ) : (
          <>
            {prev && (
              <button
                type="button"
                onClick={() => orderService.setStatus(order.id, prev)}
                aria-label="Move back a step"
                title="Move back a step"
                className="grid size-11 shrink-0 place-items-center rounded-[10px] text-muted transition hover:bg-sand-200 hover:text-ink"
              >
                <Undo2 className="size-[1.1rem]" />
              </button>
            )}
            {next && (
              <button
                type="button"
                onClick={() => orderService.setStatus(order.id, next.to)}
                className={cn(
                  'min-h-11 flex-1 rounded-[10px] px-3 text-[0.98rem] font-semibold transition',
                  next.cls,
                  order.status === 'preparing' && allChecked && 'ring-4 ring-green/25',
                )}
              >
                {next.label}
              </button>
            )}
          </>
        )}
      </footer>
    </motion.article>
  )
})

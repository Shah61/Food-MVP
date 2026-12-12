import { memo, useEffect, useRef, type Ref } from 'react'
import { motion } from 'motion/react'
import { Ban, Check, ChefHat, CircleCheckBig, Languages, PencilLine, StickyNote, Undo2, UtensilsCrossed } from 'lucide-react'
import { LANG_META } from '@/i18n/strings'
import { cn } from '@/lib/cn'
import { kitchenLine } from '@/lib/pricing'
import { clock, elapsed } from '@/lib/time'
import { useClock } from '@/lib/clock'
import { orderService } from '@/services/localOrderService'
import type { Order, OrderStatus } from '@/services/orderTypes'

const MIN = 60_000

/** Ticket age → colour. Matches common QSR targets (under 5 min good, 8+ late). */
export function ageTone(ms: number) {
  if (ms >= 8 * MIN) return 'late'
  if (ms >= 5 * MIN) return 'warn'
  return 'ok'
}

const AGE_CLASS = {
  ok: 'bg-green text-white',
  warn: 'bg-gold text-ink',
  late: 'bg-red text-white ring-4 ring-red/30',
}

const STATUS_BAR: Record<OrderStatus, string> = {
  new: 'bg-red',
  preparing: 'bg-gold',
  ready: 'bg-green',
  completed: 'bg-board-line',
  cancelled: 'bg-board-line',
}

const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string; icon: typeof ChefHat; cls: string }>> = {
  new: { to: 'preparing', label: 'Start', icon: ChefHat, cls: 'bg-gold text-ink hover:brightness-95' },
  preparing: { to: 'ready', label: 'Ready', icon: CircleCheckBig, cls: 'bg-green text-white hover:brightness-110' },
  ready: { to: 'completed', label: 'Served', icon: UtensilsCrossed, cls: 'bg-ink text-cream hover:bg-ink-2' },
}
const PREV: Partial<Record<OrderStatus, OrderStatus>> = { preparing: 'new', ready: 'preparing' }

const TONE_CLASS = {
  remove: 'text-red font-bold uppercase tracking-wide',
  extra: 'text-green font-bold uppercase tracking-wide',
  swap: 'text-blue font-bold',
  info: 'text-muted',
}
const TONE_MARK = { remove: '✕', extra: '+', swap: '↻', info: '·' }

/** The only part of a ticket that changes every second. */
function TicketAge({ order }: { order: Order }) {
  const now = useClock()
  const cancelled = order.status === 'cancelled'
  const ref = order.status === 'ready' ? (order.statusAt.ready ?? order.updatedAt) : order.createdAt
  const age = now - ref
  const tone = ageTone(now - order.createdAt)
  return (
    <div className="ml-auto text-right leading-none @max-[17rem]:ml-0 @max-[17rem]:flex @max-[17rem]:w-full @max-[17rem]:items-center @max-[17rem]:gap-2 @max-[17rem]:text-left">
      {order.status === 'ready' ? (
        <span className="rounded-md bg-green-soft px-2 py-1 font-mono text-[1.05rem] font-bold text-green tabular-nums">{elapsed(age)}</span>
      ) : cancelled ? null : (
        <span className={cn('rounded-md px-2 py-1 font-mono text-[1.15rem] font-bold tabular-nums transition-colors duration-500', AGE_CLASS[tone])}>{elapsed(age)}</span>
      )}
      <span className="mt-1.5 block text-[0.72rem] font-semibold text-muted @max-[17rem]:mt-0">
        {order.status === 'ready' ? 'waiting since ' + clock(ref) : 'in ' + clock(order.createdAt)}
      </span>
    </div>
  )
}

const FLASH_KEYFRAMES: Keyframe[] = [
  { boxShadow: '0 0 0 0 rgb(255 188 13 / 0)' },
  { boxShadow: '0 0 0 6px rgb(255 188 13 / 0.85)' },
  { boxShadow: '0 0 0 0 rgb(255 188 13 / 0)' },
]

/**
 * Memoised: a ticket re-renders only when its order changes, not on every clock tick.
 * `flashAt` is when the ticket last changed (new, edited, cancelled); it pulses gold then.
 */
export const Ticket = memo(function Ticket({ order, flashAt, ref: outerRef }: { order: Order; flashAt?: number; ref?: Ref<HTMLElement> }) {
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
    const anim = self.current.animate(FLASH_KEYFRAMES, { duration: 1200, iterations: 3, easing: 'ease-in-out' })
    return () => anim.cancel()
  }, [flashAt])
  const next = NEXT[order.status]
  const prev = PREV[order.status]
  const allChecked = order.lines.length > 0 && order.lines.every((l) => order.checked.includes(l.id))

  return (
    <motion.article
      ref={setRef}
      layout
      layoutId={order.id}
      initial={{ opacity: 0, y: -18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', damping: 30, stiffness: 320 }}
      className={cn(
        '@container relative overflow-hidden rounded-[18px] bg-ticket text-ink shadow-[0_10px_30px_-18px_rgb(0_0_0/0.9)]',
        cancelled && 'opacity-95',
      )}
      aria-label={`Order ${order.number}, table ${order.table}`}
      data-order={order.id}
    >
      <div className={cn('h-1.5', STATUS_BAR[order.status])} />

      {/* Header: number, table, age */}
      <header className="flex flex-wrap items-center gap-x-2.5 gap-y-2 px-3.5 pb-2 pt-2.5">
        <span className="font-mono text-[1.6rem] font-extrabold leading-none tracking-tight">{order.number}</span>
        <span className="rounded-lg bg-ink px-2 py-1 font-display text-[1.05rem] font-bold leading-none text-gold">T{order.table}</span>
        {order.lang !== 'en' && (
          <span className="inline-flex items-center gap-1 rounded-md bg-cream-2 px-1.5 py-0.5 text-[0.72rem] font-bold text-ink-2" title="Guest’s language">
            <Languages className="size-3" /> {LANG_META[order.lang].short}
          </span>
        )}
        {order.payment && (
          <span className="rounded-md bg-green px-1.5 py-0.5 text-[0.72rem] font-extrabold tracking-wider text-white" title={`Paid by ${order.payment.method} · ${order.payment.ref}`}>
            PAID
          </span>
        )}
        <TicketAge order={order} />
      </header>

      {/* Deals the guest accepted: crew packs these as the bundle */}
      {order.deals?.map((d) => (
        <div key={d.dealId + d.lineIds.join()} className="mx-2.5 mb-2 flex items-center gap-2 rounded-xl bg-green-soft px-2.5 py-1.5 text-[0.82rem] font-extrabold uppercase tracking-wide text-green" data-ticket-deal>
          <span className="rounded bg-green px-1.5 py-0.5 text-[0.68rem] text-white">DEAL</span>
          <span className="min-w-0 flex-1 truncate">{d.name}</span>
        </div>
      ))}

      {/* Modified banner */}
      {pending.length > 0 && !cancelled && (
        <div className="stripes mx-2.5 mb-2 rounded-xl border-2 border-gold bg-gold-soft p-2.5">
          <div className="flex items-center gap-2">
            <PencilLine className="size-4 text-amber" />
            <p className="flex-1 text-[0.85rem] font-extrabold uppercase tracking-wider text-amber">Modified by guest</p>
            <button
              type="button"
              onClick={() => orderService.acknowledgeAmendments(order.id)}
              className="min-h-9 rounded-full bg-ink px-3 text-[0.82rem] font-bold text-cream"
            >
              Got it
            </button>
          </div>
          <ul className="mt-1.5 space-y-1">
            {pending.flatMap((a) => a.lines).map((l, i) => (
              <li key={i} className="flex gap-2 text-[0.92rem] font-semibold leading-snug">
                <span
                  className={cn(
                    'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[0.7rem] font-bold text-white',
                    l.kind === 'added' ? 'bg-green' : l.kind === 'removed' ? 'bg-red' : 'bg-blue',
                  )}
                >
                  {l.kind === 'added' ? '+' : l.kind === 'removed' ? '−' : '↻'}
                </span>
                <span className={cn(l.kind === 'removed' && 'line-through decoration-2 opacity-80')}>{l.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Items */}
      <ul className="border-t border-dashed border-line-2">
        {order.lines.map((line) => {
          const k = kitchenLine(line)
          const done = order.checked.includes(line.id)
          return (
            <li key={line.id}>
              <button
                type="button"
                disabled={cancelled || order.status === 'new'}
                onClick={() => orderService.toggleChecked(order.id, line.id)}
                className={cn(
                  'flex w-full gap-3 border-b border-dashed border-line-2 px-3.5 py-2.5 text-left transition enabled:hover:bg-cream/60',
                  done && 'opacity-45',
                )}
              >
                <span
                  className={cn(
                    'grid h-10 min-w-10 shrink-0 place-items-center rounded-xl px-1 font-mono text-[1.25rem] font-extrabold',
                    done ? 'bg-green text-white' : k.qty > 1 ? 'bg-gold text-ink' : 'bg-ink text-cream',
                  )}
                >
                  {done ? <Check className="size-5" strokeWidth={3} /> : k.qty}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-[1.08rem] font-bold leading-tight', done && 'line-through')}>
                    {k.title}
                    {k.badges.map((b) => (
                      <span key={b} className="ml-1.5 inline-block translate-y-[-1px] rounded-md bg-ink/[0.07] px-1.5 py-px align-middle text-[0.7rem] font-extrabold tracking-wider text-ink-2">
                        {b}
                      </span>
                    ))}
                  </span>
                  {k.details.length > 0 && (
                    <span className="mt-0.5 block space-y-px text-[0.9rem] leading-snug">
                      {k.details.map((d, i) => (
                        <span key={i} className={cn('block', TONE_CLASS[d.tone])}>
                          <span className="inline-block w-4 text-center">{TONE_MARK[d.tone]}</span>
                          {d.text}
                        </span>
                      ))}
                    </span>
                  )}
                  {k.note && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-gold-soft px-1.5 py-0.5 text-[0.85rem] font-bold text-amber">
                      <StickyNote className="size-3.5" /> “{k.note}”
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {order.note && (
        <div className="mx-3 mt-2.5 flex gap-2 rounded-xl bg-gold-soft px-3 py-2 text-[0.95rem] font-bold text-ink">
          <StickyNote className="mt-0.5 size-4 shrink-0 text-amber" />
          <span>“{order.note}”</span>
        </div>
      )}

      {/* Actions */}
      <footer className="relative z-10 flex gap-2 p-3">
        {cancelled ? (
          <button
            type="button"
            onClick={() => orderService.acknowledgeCancel(order.id)}
            className="min-h-12 flex-1 rounded-xl border-2 border-red bg-paper text-[1rem] font-extrabold text-red"
          >
            Clear ticket
          </button>
        ) : (
          <>
            {prev && (
              <button
                type="button"
                onClick={() => orderService.setStatus(order.id, prev)}
                aria-label="Move back"
                title="Move back"
                className="grid size-12 shrink-0 place-items-center rounded-xl bg-cream-2 text-ink-2 transition hover:bg-line"
              >
                <Undo2 className="size-5" />
              </button>
            )}
            {next && (
              <button
                type="button"
                onClick={() => orderService.setStatus(order.id, next.to)}
                className={cn(
                  'flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl text-[1.05rem] font-extrabold transition active:scale-[0.98]',
                  next.cls,
                  order.status === 'preparing' && allChecked && 'ring-4 ring-green/30',
                )}
              >
                <next.icon className="size-5" /> {next.label}
              </button>
            )}
          </>
        )}
      </footer>

      {cancelled && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="absolute inset-0 bg-ticket/55" />
          <span className="relative -rotate-12 whitespace-nowrap rounded-xl border-[5px] border-red px-[0.5em] py-[0.2em] font-display text-[min(2rem,8.5cqi)] font-extrabold tracking-widest text-red">
            <Ban className="-mt-[0.15em] mr-[0.2em] inline size-[0.85em]" strokeWidth={3} />
            CANCELLED
          </span>
        </div>
      )}
    </motion.article>
  )
})

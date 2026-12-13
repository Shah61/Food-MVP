import { Check, ChevronRight, MessageCircle, Receipt, ShoppingBag, Tag } from 'lucide-react'
import { FoodImage, Price } from '@/components/ui/primitives'
import { activeDeals, orderTotal } from '@/lib/deals'
import { HANDS_FREE } from '@/lib/mode'
import { lineDetails, lineTitle, lineTotal, linesCount } from '@/lib/pricing'
import { cn } from '@/lib/cn'
import { useCart } from '@/store/cart'
import { useChat } from '@/store/chat'
import { ordersForSession, useOrders } from '@/store/orders'
import { useSettings, useT } from '@/store/settings'
import { useUi } from '@/store/ui'

/** A desktop view of the same order, with checkout staying in the existing flow. */
export function DesktopOrder() {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const cart = useCart((s) => s.lines)
  const applied = useCart((s) => s.deals)
  const note = useCart((s) => s.note)
  const table = useChat((s) => s.table)
  const sessionId = useChat((s) => s.sessionId)
  const orders = useOrders((s) => s.orders)
  const latest = ordersForSession(orders, sessionId)[0]
  const order = cart.length ? undefined : latest
  const lines = order?.lines ?? cart
  const deals = order?.deals ?? activeDeals(cart, applied).fits.map((f) => ({ name: f.deal.name, saving: f.saving }))
  const total = order?.total ?? orderTotal(cart, applied)
  const count = linesCount(lines)
  const orderNote = order?.note ?? note
  const saved = deals.reduce((n, d) => n + d.saving, 0)

  return (
    <aside className="guest-order hidden min-h-0 flex-col overflow-y-auto border-l border-line bg-paper" aria-label={t('review.title')}>
      <div className="shrink-0 border-b border-dashed border-line-2 p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <span id="desktop-tray-target" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-cream-2 text-ink">
            <Receipt className="size-5" />
          </span>
          <span className="rounded-full border border-line px-3 py-1.5 text-[0.8rem] font-semibold text-muted">
            {t('table')} {table} · {t('dineIn')}
          </span>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="font-display text-[1.5rem] font-bold tracking-tight">{t('review.title')}</h2>
          {count > 0 && <span className="text-[0.85rem] text-muted">{count === 1 ? t('tray.item') : t('tray.items', { n: count })}</span>}
        </div>
        {order && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[0.85rem] font-semibold">
            <span className="font-mono">{order.number}</span>
            <span className={cn('rounded-full px-2.5 py-1', order.status === 'cancelled' ? 'bg-red-soft text-red' : 'bg-green-soft text-green')}>
              {t(`status.${order.status}`)}
            </span>
            {order.payment && <span className="inline-flex items-center gap-1 text-green"><Check className="size-3.5" />{t('pay.paid')}</span>}
          </div>
        )}
      </div>

      <div className="min-h-40 flex-1 overflow-y-auto overscroll-contain p-6">
        {lines.length ? (
          <ul className="space-y-5">
            {lines.map((line) => (
              <li key={line.id} className="flex items-start gap-3">
                <div className="relative shrink-0">
                  <FoodImage productId={line.productId} className="size-14 rounded-2xl" imgClassName="p-1" />
                  <span className="absolute -bottom-1 -right-1 grid min-w-5 place-items-center rounded-full bg-ink px-1 text-[0.7rem] font-bold text-paper ring-2 ring-paper">{line.qty}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[0.95rem] font-semibold leading-snug [overflow-wrap:anywhere]">{lineTitle(line, lang)}</p>
                  <p className="mt-1 text-[0.78rem] leading-relaxed text-muted [overflow-wrap:anywhere]">{lineDetails(line, lang).join(' · ')}</p>
                  <p className="mt-1.5 text-[0.88rem] font-bold tabular-nums">RM{lineTotal(line).toFixed(2)}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="guest-order-empty flex min-h-full flex-col items-center justify-center text-center">
            <div className="relative mb-7 grid size-48 shrink-0 place-items-center rounded-full border border-line bg-cream">
              <div aria-hidden className="absolute inset-3 rounded-full border border-dashed border-line-2" />
              <ShoppingBag className="size-14 text-ink/20" strokeWidth={1.2} aria-hidden />
              <span aria-hidden className="absolute -right-1 top-3 grid size-11 place-items-center rounded-full bg-gold text-ink shadow-card">
                <MessageCircle className="size-5" />
              </span>
            </div>
            <h3 className="max-w-64 font-display text-[1.45rem] font-bold leading-tight tracking-tight">{t('desktop.emptyTitle')}</h3>
            <p className="mt-3 max-w-64 text-[0.9rem] leading-relaxed text-muted">{t('desktop.emptyHint')}</p>
          </div>
        )}
        {orderNote && <p className="mt-5 rounded-xl bg-gold-soft p-3 text-[0.85rem] text-ink-2">“{orderNote}”</p>}
      </div>

      <div className="shrink-0 border-t border-dashed border-line-2 p-6">
        {lines.length > 0 && (
          <>
            {deals.map((deal, i) => (
              <div key={i} className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[0.8rem] font-semibold text-green">
                <span><Tag className="mr-1 inline size-3.5" />{deal.name}</span>
                <span className="shrink-0 tabular-nums">−RM{deal.saving.toFixed(2)}</span>
              </div>
            ))}
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[0.9rem] font-semibold">{t('review.total')}</p>
                <p className="mt-1 text-[0.73rem] text-muted">{t('review.sst')}</p>
              </div>
              <Price value={total} className="text-[1.8rem]" />
            </div>
            {saved > 0 && <p className="mt-2 text-[0.85rem] font-semibold text-green">{t('deal.saved', { amount: `RM${saved.toFixed(2)}` })}</p>}
            {!HANDS_FREE && !order && (
              <button type="button" onClick={() => useUi.getState().openSheet('review')} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-2 font-bold text-cream transition hover:bg-ink-2">
                {t('tray.review')}<ChevronRight className="size-4 shrink-0" />
              </button>
            )}
          </>
        )}
        {!order && (HANDS_FREE || !lines.length) && (
          <p className={cn('flex items-start gap-2 text-[0.8rem] leading-relaxed text-muted', lines.length > 0 && 'mt-4')}>
            <MessageCircle className="mt-0.5 size-4 shrink-0" />{t('desktop.orderHint')}
          </p>
        )}
      </div>
    </aside>
  )
}

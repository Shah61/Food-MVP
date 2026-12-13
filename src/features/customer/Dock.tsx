import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { ArrowUp, ChefHat, ChevronRight } from 'lucide-react'
import { FoodImage, Price } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { linesCount } from '@/lib/pricing'
import { orderTotal } from '@/lib/deals'
import { useCart } from '@/store/cart'
import { etaMinutes, useChat } from '@/store/chat'
import { ordersForSession, useOrders } from '@/store/orders'
import { useT } from '@/store/settings'
import { useUi } from '@/store/ui'
import type { StringKey } from '@/i18n/strings'
import { HANDS_FREE } from '@/lib/mode'

function OrderTray() {
  const t = useT()
  const lines = useCart((s) => s.lines)
  const deals = useCart((s) => s.deals)
  const version = useCart((s) => s.version)
  const editing = useCart((s) => s.editingOrderId)
  const sessionId = useChat((s) => s.sessionId)
  const orders = useOrders((s) => s.orders)
  const openSheet = useUi((u) => u.openSheet)
  const editingOrder = orders.find((o) => o.id === editing)
  const active = ordersForSession(orders, sessionId).find((o) => ['new', 'preparing', 'ready'].includes(o.status))
  // While the order summary is the newest thing in the chat, it is the review: no second button for it.
  const reviewing = useChat((s) => {
    const last = s.messages[s.messages.length - 1]
    return last?.role === 'assistant' && last.blocks.some((b) => b.type === 'review' && !b.submittedOrderId && b.stage !== 'declined')
  })

  if (!lines.length && active) {
    const dot = active.status === 'ready' ? 'bg-green' : active.status === 'preparing' ? 'bg-gold-deep' : 'bg-muted'
    // Only a moving order pulses; a received one is simply waiting.
    const live = active.status !== 'new'
    return (
      <button
        type="button"
        onClick={() => document.getElementById(`tracker-${active.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
        className="guest-tray @container w-full rounded-2xl border border-line bg-paper text-left"
      >
        <span className="flex min-h-14 w-full items-center gap-3 px-4">
        <span className="relative flex size-3 shrink-0">
          {live && <span className={cn('absolute inline-flex size-full animate-ping rounded-full opacity-60', dot)} />}
          <span className={cn('relative inline-flex size-3 rounded-full', dot)} />
        </span>
        <span className="min-w-0 flex-1 truncate font-semibold">
          {t('tracker.order')} <span className="font-mono">{active.number}</span> · {t(`status.${active.status}` as StringKey)}
        </span>
        {active.status !== 'ready' && <span className="shrink-0 text-[0.9rem] text-muted @max-[26rem]:hidden">{t('tracker.eta', { n: etaMinutes(active) })}</span>}
        <ChefHat className="size-5 shrink-0 text-muted" />
        </span>
      </button>
    )
  }
  if (!lines.length || reviewing) return null

  const count = linesCount(lines)
  const thumbs = [...new Set(lines.map((l) => l.productId))].slice(-1)
  return (
    <motion.button
      type="button"
      onClick={() => !HANDS_FREE && openSheet('review')}
      disabled={HANDS_FREE}
      initial={{ y: 30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="guest-tray @container w-full rounded-[22px] bg-ink text-left text-cream transition active:scale-[0.99]"
    >
      <span className="flex min-h-[3.75rem] w-full items-center gap-3 py-2 pl-2 pr-4 @max-[20rem]:pl-4">
      <motion.div key={version} id="tray-target" className="flex -space-x-3 pl-0.5 @max-[20rem]:hidden" animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 0.4 }}>
        {thumbs.map((id) => (
          <FoodImage key={id} productId={id} className="size-11 rounded-full bg-paper ring-2 ring-ink" plate={false} imgClassName="p-0.5" />
        ))}
      </motion.div>
      <div className="min-w-0 shrink-0 whitespace-nowrap leading-tight">
        <p className="text-[0.85rem] text-cream/65">
          {editingOrder ? t('tray.editing', { num: editingOrder.number }) : count === 1 ? t('tray.item') : t('tray.items', { n: count })}
        </p>
        <Price value={orderTotal(lines, deals)} className="text-[1.25rem]" />
      </div>
      {!HANDS_FREE && (
        <span className={cn('ml-auto inline-flex min-w-0 items-center gap-1 text-[1.02rem] font-bold', editingOrder ? 'text-gold' : 'text-cream')}>
          <span className="truncate">{t('tray.review')}</span>
          <ChevronRight className="size-5 shrink-0" />
        </span>
      )}
      </span>
    </motion.button>
  )
}

function Composer() {
  const t = useT()
  const draft = useChat((s) => s.draft)
  const setDraft = useChat((s) => s.setDraft)
  const send = useChat((s) => s.send)
  const thinking = useChat((s) => s.thinking)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const ready = draft.trim().length > 0 && !thinking

  // Auto-grow the textarea.
  useEffect(() => {
    const el = taRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 132) + 'px'
  }, [draft])

  const submit = () => {
    if (draft.trim()) void send(draft)
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="flex items-end gap-2 rounded-[28px] border border-line bg-paper p-1.5 pl-4 shadow-card transition-colors focus-within:border-ink/40 focus-within:ring-4 focus-within:ring-gold/35"
    >
      <label htmlFor="composer" className="sr-only">
        {t('composer.placeholder')}
      </label>
      <textarea
        id="composer"
        ref={taRef}
        rows={1}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
        placeholder={t('composer.placeholder')}
        className="max-h-[8.25rem] min-h-12 flex-1 resize-none bg-transparent py-3 text-[1.06rem] leading-6 text-ink outline-none placeholder:text-faint focus-visible:outline-none"
        enterKeyHint="send"
      />
      {/* Always in the same place; it lights up once there is something to send. */}
      <button
        type="submit"
        data-send
        disabled={!ready}
        aria-label={t('composer.send')}
        className={cn(
          'grid size-12 shrink-0 place-items-center rounded-full transition duration-200 active:scale-90',
          ready ? 'bg-red text-white shadow-[0_6px_14px_-6px_rgb(218_41_28/0.8)]' : 'bg-cream-2 text-faint',
        )}
      >
        <ArrowUp className="size-6" strokeWidth={2.6} />
      </button>
    </form>
  )
}

export function Dock() {
  return (
    <div className="guest-dock z-20 shrink-0 border-t border-line bg-cream">
      <div className="guest-dock-inner mx-auto max-w-[560px] space-y-2 px-3 pb-[max(env(safe-area-inset-bottom),12px)] pt-2.5">
        <OrderTray />
        <Composer />
      </div>
    </div>
  )
}

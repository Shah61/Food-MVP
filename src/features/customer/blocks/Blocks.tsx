import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Bell,
  Check,
  ChefHat,
  ChevronDown,
  ChevronRight,
  HandPlatter,
  Hand,
  LoaderCircle,
  Minus,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  UtensilsCrossed,
  WifiOff,
  QrCode,
  CreditCard,
  Wallet,
  X,
  Tag,
} from 'lucide-react'
import type { ChatMessage, ChoiceOption, OrderChange, UIBlock } from '@/ai/types'
import type { LineItem } from '@/data/types'
import { FoodImage, Price } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { lineDetails, lineTitle, lineTotal, linesCount, linesTotal, unitPrice } from '@/lib/pricing'
import { DEAL_MAP, activeDeals, fitFor } from '@/lib/deals'
import { clock } from '@/lib/time'
import { useCart } from '@/store/cart'
import { etaMinutes, useChat } from '@/store/chat'
import { useOrders } from '@/store/orders'
import { useSettings, useT } from '@/store/settings'
import { useUi } from '@/store/ui'
import type { OrderStatus, PayMethod } from '@/services/orderTypes'
import { addFromUi } from '../cartActions'
import { BlockTitle, ProductsView } from './ProductCards'
import { HANDS_FREE } from '@/lib/mode'

export function BlockView({ block, message, active }: { block: UIBlock; message: ChatMessage; active: boolean }) {
  switch (block.type) {
    case 'products':
      return <ProductsView block={block} />
    case 'combos':
      return <CombosView block={block} />
    case 'changes':
      return <ChangesCard block={block} />
    case 'choices':
      return <ChoicesView block={block} messageId={message.id} active={active} />
    case 'review':
      return HANDS_FREE ? <CheckoutCard block={block} messageId={message.id} /> : <ReviewCard block={block} />
    case 'deal':
      return <DealCard block={block} messageId={message.id} />
    case 'tracker':
      return <TrackerCard orderId={block.orderId} />
    case 'statusUpdate':
      return <StatusPill orderId={block.orderId} status={block.status as OrderStatus} at={message.at} />
    case 'staff':
      return <StaffCard callId={block.callId} />
    case 'error':
      return <ErrorBlock messageId={message.id} submit={block.retrySubmit} />
  }
}

// ───────── Combos ─────────
function CombosView({ block }: { block: Extract<UIBlock, { type: 'combos' }> }) {
  const t = useT()
  return (
    <div>
      {block.title && <BlockTitle>{block.title}</BlockTitle>}
      <div className="space-y-2.5">
        {block.combos.map((c) => (
          <ComboRow key={c.id} combo={c} label={t('card.add')} />
        ))}
      </div>
    </div>
  )
}

function ComboRow({ combo, label }: { combo: Extract<UIBlock, { type: 'combos' }>['combos'][number]; label: string }) {
  const [done, setDone] = useState(false)
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  return (
    <div className="flex items-center gap-3 rounded-[22px] border border-line bg-paper p-2.5 pr-3 shadow-card">
      <div ref={setEl} className="relative h-[4.2rem] w-[5.5rem] shrink-0">
        <FoodImage productId={combo.items[0].productId} className="absolute left-0 top-0 size-[4.2rem] rounded-full" imgClassName="p-1.5" />
        <FoodImage productId={combo.items[1].productId} className="absolute -bottom-1 right-0 size-[2.9rem] rounded-full ring-4 ring-paper" imgClassName="p-1" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[0.95rem] font-semibold leading-snug">{combo.title}</p>
        <Price value={combo.total} className="text-[1.15rem]" />
      </div>
      <button
        type="button"
        aria-label={`${label}: ${combo.title}`}
        onClick={() => {
          addFromUi(combo.items, el)
          setDone(true)
          setTimeout(() => setDone(false), 1400)
        }}
        className={cn('grid size-12 shrink-0 place-items-center rounded-full text-white shadow-card transition active:scale-90', done ? 'bg-green' : 'bg-red')}
      >
        {done ? <Check className="size-5" strokeWidth={3} /> : <Plus className="size-6" strokeWidth={3} />}
      </button>
    </div>
  )
}

// ───────── Order change receipt ─────────
function diffDetails(before: LineItem, after: LineItem, lang: ReturnType<typeof useSettings.getState>['lang']) {
  const a = lineDetails(before, lang)
  const b = lineDetails(after, lang)
  return { removed: a.filter((x) => !b.includes(x)), added: b.filter((x) => !a.includes(x)) }
}

const KIND_STYLE = {
  added: { icon: Plus, cls: 'bg-green text-white' },
  removed: { icon: Minus, cls: 'bg-red text-white' },
  changed: { icon: RefreshCw, cls: 'bg-amber text-white' },
}

function ChangeRow({ c }: { c: OrderChange }) {
  const lang = useSettings((s) => s.lang)
  const K = KIND_STYLE[c.kind]
  const line = { ...c.line, qty: c.qty }
  const details = lineDetails(line, lang)
  const diff = c.kind === 'changed' && c.before ? diffDetails(c.before, c.line, lang) : null
  const titleChanged = c.kind === 'changed' && c.before && lineTitle(c.before, lang) !== lineTitle(c.line, lang)
  return (
    <motion.li initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="flex items-start gap-3 py-2.5">
      <span className="relative shrink-0">
        <FoodImage productId={c.line.productId} className="size-12 rounded-xl" plate={false} imgClassName="p-0.5" />
        <span className={cn('absolute -left-1.5 -top-1.5 grid size-[1.35rem] place-items-center rounded-full ring-2 ring-paper', K.cls)}>
          <K.icon className="size-3" strokeWidth={3.4} />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className={cn('min-w-0 font-semibold leading-snug [overflow-wrap:anywhere]', c.kind === 'removed' && 'text-muted line-through decoration-red/60')}>
            {c.qty}× {lineTitle(c.line, lang)}
          </p>
          <span className={cn('shrink-0 pt-0.5 text-[0.95rem] font-semibold tabular-nums', c.kind === 'removed' ? 'text-faint line-through' : 'text-ink')}>
            RM{(unitPrice(line) * c.qty).toFixed(2)}
          </span>
        </div>
        {titleChanged && <p className="text-[0.85rem] text-faint line-through">{lineTitle(c.before!, lang)}</p>}
        {diff ? (
          <p className="mt-0.5 flex flex-wrap gap-x-2 text-[0.88rem] leading-snug">
            {diff.removed.map((d) => (
              <s key={d} className="text-faint">{d}</s>
            ))}
            {diff.added.map((d) => (
              <b key={d} className="font-semibold text-amber">{d}</b>
            ))}
          </p>
        ) : (
          details.length > 0 && <p className="mt-0.5 text-[0.88rem] leading-snug text-muted">{details.join(' · ')}</p>
        )}
      </div>
    </motion.li>
  )
}

function ChangesCard({ block }: { block: Extract<UIBlock, { type: 'changes' }> }) {
  const t = useT()
  const openSheet = useUi((u) => u.openSheet)
  const kinds = new Set(block.changes.map((c) => c.kind))
  const headline = kinds.size === 1 && kinds.has('added') ? t('toast.added') : kinds.size === 1 && kinds.has('removed') ? t('toast.removed') : t('toast.updated')
  return (
    <div className="overflow-hidden rounded-[24px] border border-line bg-paper shadow-card">
      <div className="flex items-center gap-2.5 border-b border-dashed border-line-2 px-4 py-3">
        <span className="grid size-7 place-items-center rounded-full bg-green text-white">
          <Check className="size-4" strokeWidth={3} />
        </span>
        <span className="font-semibold">{headline}</span>
        {block.editingOrderId && <span className="rounded-full bg-amber-soft px-2 py-0.5 text-[0.75rem] font-bold text-amber">{t('tracker.modified')}</span>}
      </div>
      <ul className="divide-y divide-dashed divide-line px-4">
        {block.changes.map((c, i) => (
          <ChangeRow key={i} c={c} />
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-cream-2/70 px-4 py-3">
        <div className="whitespace-nowrap">
          <p className="text-[0.78rem] font-semibold uppercase tracking-wide text-muted">
            {t('review.total')} · {block.count === 1 ? t('tray.item') : t('tray.items', { n: block.count })}
          </p>
          <Price value={block.total} className="text-[1.35rem]" />
        </div>
        {!HANDS_FREE && (
          <button
            type="button"
            onClick={() => openSheet('review')}
            className="ml-auto inline-flex min-h-12 items-center gap-1 whitespace-nowrap rounded-full bg-ink px-4 font-semibold text-cream transition active:scale-95"
          >
            {t('tray.review')}
            <ChevronRight className="size-5" />
          </button>
        )}
      </div>
    </div>
  )
}

// ───────── Choice buttons ─────────
function ChoicesView({ block, messageId, active }: { block: Extract<UIBlock, { type: 'choices' }>; messageId: string; active: boolean }) {
  const choose = useChat((s) => s.choose)
  const thinking = useChat((s) => s.thinking)
  const selected = block.options.find((o) => o.id === block.selected)
  // "Is that all?" only on the newest reply; older copies step aside.
  const finish = block.options[0]?.id.startsWith('f_')
  const latest = useChat((s) => s.messages.findLast((m) => m.role === 'assistant')?.id === messageId)
  if (finish && !latest && !selected) return null
  if (selected) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full bg-cream-2 px-3 py-1.5 text-[0.9rem] font-semibold text-muted">
        <Check className="size-4 text-green" strokeWidth={3} /> {selected.label}
      </div>
    )
  }
  const tone = (o: ChoiceOption) =>
    o.tone === 'primary'
      ? 'bg-red text-white hover:bg-red-dark border-transparent'
      : o.tone === 'danger'
        ? 'bg-paper text-red border-red/40 hover:bg-red-soft'
        : 'bg-paper text-ink border-line hover:bg-cream-2'
  return (
    <div className={cn('grid gap-2', !active && 'pointer-events-none opacity-45')} aria-disabled={!active} data-choices={finish ? 'finish' : 'item'}>
      {block.title && <p className="text-[0.95rem] font-semibold text-ink-2">{block.title}</p>}
      {block.options.map((o, i) => (
        <motion.button
          key={o.id}
          type="button"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 * i }}
          disabled={!active || thinking}
          data-choice={o.id}
          onClick={() => choose(messageId, o.id)}
          className={cn('flex min-h-14 items-center justify-between gap-3 rounded-2xl border-2 px-5 text-left text-[1.02rem] font-bold shadow-card transition active:scale-[0.98]', tone(o))}
        >
          {o.label}
          <ChevronRight className="size-5 shrink-0 opacity-70" />
        </motion.button>
      ))}
    </div>
  )
}

// ───────── Order review (live) ─────────
function ReceiptLines({ lines, compact }: { lines: LineItem[]; compact?: boolean }) {
  const lang = useSettings((s) => s.lang)
  return (
    <ul className="space-y-2.5">
      {lines.map((l) => (
        <li key={l.id} className="flex items-start gap-2.5">
          <span className="w-7 shrink-0 font-display text-[1.05rem] font-bold tabular-nums">{l.qty}×</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-end gap-2">
              <span className="font-semibold leading-snug">{lineTitle(l, lang)}</span>
              <span className="dotted-leader mb-1.5 h-2 min-w-4 flex-1" aria-hidden />
              <span className="shrink-0 font-semibold tabular-nums">{lineTotal(l).toFixed(2)}</span>
            </div>
            {!compact && lineDetails(l, lang).length > 0 && (
              <p className="text-[0.86rem] leading-snug text-muted">{lineDetails(l, lang).join(' · ')}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

function ReviewCard({ block }: { block: Extract<UIBlock, { type: 'review' }> }) {
  const t = useT()
  const lines = useCart((s) => s.lines)
  const editing = useCart((s) => s.editingOrderId)
  const table = useChat((s) => s.table)
  const submitting = useChat((s) => s.submitting)
  const submit = useChat((s) => s.submitOrder)
  const openSheet = useUi((u) => u.openSheet)
  const order = useOrders((s) => s.orders.find((o) => o.id === block.submittedOrderId))

  if (block.submittedOrderId) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full bg-green-soft px-3.5 py-2 text-[0.92rem] font-semibold text-green">
        <Check className="size-4" strokeWidth={3} /> {t('toast.sent')}
        {order && <span className="font-mono">· {order.number}</span>}
      </div>
    )
  }
  if (!lines.length) {
    return <div className="rounded-2xl border border-dashed border-line-2 px-4 py-3 text-muted">{t('review.empty')}</div>
  }
  const total = linesTotal(lines)
  return (
    <div className="zigzag-bottom overflow-hidden rounded-t-[24px] bg-paper pb-4 shadow-card ring-1 ring-line">
      <div className="flex items-baseline justify-between gap-2 px-5 pb-3 pt-4">
        <h4 className="font-display text-[1.25rem] font-bold">{t('review.title')}</h4>
        <span className="text-[0.88rem] text-muted">
          {t('table')} {table} · {t('dineIn')}
        </span>
      </div>
      <div className="border-y border-dashed border-line-2 px-5 py-3.5">
        <ReceiptLines lines={lines} />
      </div>
      <div className="flex items-end justify-between px-5 pt-3">
        <div>
          <p className="text-[0.82rem] font-semibold uppercase tracking-wide text-muted">{t('review.total')}</p>
          <p className="text-[0.78rem] text-faint">{t('review.sst')}</p>
        </div>
        <Price value={total} className="text-[1.8rem]" />
      </div>
      <div className="grid gap-2 px-5 pt-3">
        <button
          type="button"
          data-submit
          onClick={() => void submit()}
          disabled={submitting}
          className="flex min-h-[3.6rem] items-center justify-center gap-2 rounded-2xl bg-red text-[1.08rem] font-bold text-white shadow-card transition hover:bg-red-dark active:scale-[0.98] disabled:opacity-80"
        >
          {submitting ? <LoaderCircle className="size-5 animate-spin" /> : <ChefHat className="size-5" />}
          {submitting ? t('review.sending') : editing ? t('review.sendUpdate') : t('review.send')}
        </button>
        <button type="button" onClick={() => openSheet('review')} className="min-h-12 rounded-2xl font-semibold text-ink-2 hover:bg-cream-2">
          {t('review.edit')}
        </button>
        <p className="text-center text-[0.82rem] text-muted">{t('review.payNote')}</p>
      </div>
    </div>
  )
}

// ───────── Hands-free checkout: Yes / No, then mock payment ─────────
const METHODS: { id: PayMethod; icon: typeof QrCode }[] = [
  { id: 'duitnow', icon: QrCode },
  { id: 'card', icon: CreditCard },
  { id: 'ewallet', icon: Wallet },
]

function CheckoutCard({ block, messageId }: { block: Extract<UIBlock, { type: 'review' }>; messageId: string }) {
  const t = useT()
  const lines = useCart((s) => s.lines)
  const applied = useCart((s) => s.deals)
  const table = useChat((s) => s.table)
  const paying = useChat((s) => s.paying)
  const submitting = useChat((s) => s.submitting)
  const { confirmReview, declineReview, payOrder } = useChat.getState()
  const order = useOrders((s) => s.orders.find((o) => o.id === block.submittedOrderId))
  // Only the newest summary is live; older ones step aside.
  const latest = useChat((s) => s.messages.findLast((m) => m.blocks.some((b) => b.type === 'review'))?.id === messageId)
  const [method, setMethod] = useState<PayMethod>('duitnow')

  if (block.submittedOrderId) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full bg-green-soft px-3.5 py-2 text-[0.92rem] font-semibold text-green" data-paid>
        <Check className="size-4" strokeWidth={3} /> {t('pay.paid')} · {t('toast.sent')}
        {order && <span className="font-mono">· {order.number}</span>}
      </div>
    )
  }
  if (!latest) return null
  if (block.stage === 'declined') {
    return (
      <div className="inline-flex items-center gap-2 rounded-full bg-cream-2 px-3.5 py-2 text-[0.92rem] font-semibold text-muted">
        <X className="size-4" strokeWidth={3} /> {t('confirm.declined')}
      </div>
    )
  }
  if (!lines.length) {
    return <div className="rounded-2xl border border-dashed border-line-2 px-4 py-3 text-muted">{t('review.empty')}</div>
  }
  const deals = activeDeals(lines, applied).fits
  const saved = deals.reduce((n, f) => n + f.saving, 0)
  const total = Math.round((linesTotal(lines) - saved) * 100) / 100
  const pay = block.stage === 'pay'
  const busy = paying || submitting
  return (
    <div className="zigzag-bottom overflow-hidden rounded-t-[24px] bg-paper pb-4 shadow-card ring-1 ring-line" data-checkout={pay ? 'pay' : 'confirm'}>
      <div className="flex items-baseline justify-between gap-2 px-5 pb-3 pt-4">
        <h4 className="font-display text-[1.25rem] font-bold">{pay ? t('pay.title') : t('review.title')}</h4>
        <span className="text-[0.88rem] text-muted">
          {t('table')} {table} · {t('dineIn')}
        </span>
      </div>
      <div className="border-y border-dashed border-line-2 px-5 py-3.5">
        <ReceiptLines lines={lines} compact={pay} />
        {deals.map((f, i) => (
          <div key={i} className="mt-2 flex items-baseline justify-between gap-3 text-[0.92rem] font-semibold text-green" data-deal-line>
            <span className="inline-flex items-center gap-1.5">
              <Tag className="size-4" /> {f.deal.name}
            </span>
            <span className="tabular-nums">−RM{f.saving.toFixed(2)}</span>
          </div>
        ))}
      </div>
      <div className="flex items-end justify-between px-5 pt-3">
        <div>
          <p className="text-[0.82rem] font-semibold uppercase tracking-wide text-muted">{t('review.total')}</p>
          <p className="text-[0.78rem] text-faint">{t('review.sst')}</p>
        </div>
        <div className="text-right">
          <Price value={total} className="text-[1.8rem]" />
          {saved > 0 && <p className="text-[0.85rem] font-semibold text-green" data-saved>{t('deal.saved', { amount: `RM${saved.toFixed(2)}` })}</p>}
        </div>
      </div>
      {!pay ? (
        <div className="grid gap-2 px-5 pt-3">
          <p className="text-center font-semibold">{t('confirm.q')}</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-confirm="no"
              onClick={() => declineReview(messageId)}
              className="min-h-[3.4rem] rounded-2xl border-2 border-line bg-paper text-[1.02rem] font-bold text-ink transition hover:bg-cream-2 active:scale-[0.98]"
            >
              {t('confirm.no')}
            </button>
            <button
              type="button"
              data-confirm="yes"
              onClick={() => confirmReview(messageId)}
              className="min-h-[3.4rem] rounded-2xl bg-red text-[1.02rem] font-bold text-white shadow-card transition hover:bg-red-dark active:scale-[0.98]"
            >
              {t('confirm.yes')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-2.5 px-5 pt-3">
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('pay.title')}>
            {METHODS.map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={method === id}
                data-pay-method={id}
                disabled={busy}
                onClick={() => setMethod(id)}
                className={cn(
                  'flex min-h-[4.2rem] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-1 text-[0.85rem] font-semibold transition active:scale-[0.97]',
                  method === id ? 'border-ink bg-ink text-cream' : 'border-line bg-paper text-ink hover:bg-cream-2',
                )}
              >
                <Icon className="size-5" />
                {t(`pay.${id}` as const)}
              </button>
            ))}
          </div>
          <button
            type="button"
            data-pay
            disabled={busy}
            onClick={() => void payOrder(method)}
            className="flex min-h-[3.6rem] items-center justify-center gap-2 rounded-2xl bg-red text-[1.08rem] font-bold text-white shadow-card transition hover:bg-red-dark active:scale-[0.98] disabled:opacity-80"
          >
            {busy ? <LoaderCircle className="size-5 animate-spin" /> : null}
            {busy ? t('pay.processing') : t('pay.button', { amount: `RM${total.toFixed(2)}` })}
          </button>
          <p className="text-center text-[0.8rem] text-muted">
            {t('pay.after')} {t('pay.note')}
          </p>
        </div>
      )}
    </div>
  )
}

// ───────── Deal offer: the guest always decides ─────────
function DealCard({ block, messageId }: { block: Extract<UIBlock, { type: 'deal' }>; messageId: string }) {
  const t = useT()
  const deal = DEAL_MAP[block.dealId]
  const lines = useCart((s) => s.lines)
  const applied = useCart((s) => s.deals)
  const amount = `RM${block.saving.toFixed(2)}`
  if (!deal) return null
  // An open offer that no longer fits (the order changed) quietly steps aside.
  if (block.state === 'offer' && !fitFor(block.dealId, lines, applied)) return null
  if (block.state !== 'offer') {
    const yes = block.state === 'accepted'
    return (
      <div className={cn('inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[0.92rem] font-semibold', yes ? 'bg-green-soft text-green' : 'bg-cream-2 text-muted')} data-deal={block.state}>
        {yes ? <Check className="size-4" strokeWidth={3} /> : <X className="size-4" strokeWidth={3} />}
        {yes ? t('deal.applied', { name: deal.name, amount }) : t('deal.kept')}
      </div>
    )
  }
  return (
    <div className="overflow-hidden rounded-[24px] bg-paper shadow-card ring-1 ring-line" data-deal="offer">
      <div className="flex items-center gap-3 p-3 pr-4">
        <FoodImage productId={deal.image} className="size-[4.5rem] shrink-0 rounded-[18px]" imgClassName="p-1.5" />
        <div className="min-w-0 flex-1">
          <p className="font-display text-[1.1rem] font-bold leading-tight">{deal.name}</p>
          <p className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-green-soft px-2 py-0.5 text-[0.88rem] font-bold text-green">
            <Tag className="size-3.5" /> {t('deal.save', { amount })}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 px-3 pb-3">
        <button
          type="button"
          data-deal-answer="no"
          onClick={() => useChat.getState().rejectDeal(messageId)}
          className="min-h-[3.2rem] rounded-2xl border-2 border-line bg-paper font-bold text-ink transition hover:bg-cream-2 active:scale-[0.98]"
        >
          {t('deal.no')}
        </button>
        <button
          type="button"
          data-deal-answer="yes"
          onClick={() => useChat.getState().acceptDeal(messageId)}
          className="min-h-[3.2rem] rounded-2xl bg-green font-bold text-white shadow-card transition active:scale-[0.98]"
        >
          {t('deal.yes')}
        </button>
      </div>
    </div>
  )
}

// ───────── Live order tracker ─────────
const STEPS: { status: OrderStatus; icon: typeof Receipt }[] = [
  { status: 'new', icon: Receipt },
  { status: 'preparing', icon: ChefHat },
  { status: 'ready', icon: HandPlatter },
  { status: 'completed', icon: UtensilsCrossed },
]

export function TrackerCard({ orderId }: { orderId: string }) {
  const t = useT()
  const order = useOrders((s) => s.orders.find((o) => o.id === orderId))
  const [open, setOpen] = useState(false)
  if (!order) return null
  const cancelled = order.status === 'cancelled'
  const idx = STEPS.findIndex((s) => s.status === order.status)
  const hint =
    order.status === 'new' ? t('tracker.newHint')
    : order.status === 'preparing' ? t('tracker.prepHint')
    : order.status === 'ready' ? t('tracker.readyHint')
    : order.status === 'completed' ? t('tracker.servedHint')
    : t('tracker.cancelledHint')
  const showEta = order.status === 'new' || order.status === 'preparing'

  return (
    <div
      id={`tracker-${order.id}`}
      className={cn('relative overflow-hidden rounded-[26px] p-5 shadow-float', cancelled ? 'bg-cream-2 text-muted ring-1 ring-line' : 'bg-ink text-cream')}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={cn('text-[0.75rem] font-semibold uppercase tracking-[0.18em]', cancelled ? 'text-faint' : 'text-cream/55')}>{t('tracker.order')}</p>
          <p className={cn('font-mono text-[2.6rem] font-bold leading-none tracking-tight', cancelled ? 'text-faint line-through' : 'text-gold')}>{order.number}</p>
        </div>
        <div className="text-right">
          <p className={cn('text-[0.75rem] font-semibold uppercase tracking-[0.18em]', cancelled ? 'text-faint' : 'text-cream/55')}>{t('table')}</p>
          <p className="font-display text-[1.8rem] font-bold leading-none">{order.table}</p>
        </div>
      </div>

      <motion.div key={order.status} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4">
        <p className="font-display text-[1.35rem] font-bold leading-tight">{t(`status.${order.status}`)}</p>
        <p className={cn('text-[0.95rem]', cancelled ? 'text-faint' : 'text-cream/70')}>
          {hint}
          {showEta && ` · ${t('tracker.eta', { n: etaMinutes(order) })}`}
        </p>
      </motion.div>

      {!cancelled && (
        <div className="mt-4">
          <div className="relative flex items-center justify-between">
            <div className="absolute inset-x-5 top-1/2 h-1 -translate-y-1/2 rounded-full bg-cream/15" />
            <motion.div
              className="absolute left-5 top-1/2 h-1 -translate-y-1/2 rounded-full bg-gold"
              initial={false}
              animate={{ width: `calc((100% - 2.5rem) * ${Math.max(0, idx) / (STEPS.length - 1)})` }}
              transition={{ type: 'spring', damping: 24, stiffness: 120 }}
            />
            {STEPS.map((s, i) => {
              const done = i < idx
              const current = i === idx
              return (
                <div key={s.status} className="relative z-[1] grid place-items-center">
                  {current && order.status !== 'completed' && <span className="absolute size-10 animate-pulse-ring rounded-full bg-gold/50" />}
                  <span
                    className={cn(
                      'relative grid size-10 place-items-center rounded-full transition-colors duration-500',
                      done ? 'bg-gold text-ink' : current ? 'bg-gold text-ink' : 'bg-ink-2 text-cream/50',
                    )}
                  >
                    {done ? <Check className="size-5" strokeWidth={3} /> : <s.icon className="size-5" />}
                  </span>
                </div>
              )
            })}
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1 text-center text-[0.72rem] font-semibold leading-tight text-cream/60">
            {STEPS.map((s, i) => (
              <span key={s.status} className={cn('min-w-0 [overflow-wrap:anywhere]', i === idx && 'text-gold', i === 0 && 'text-left', i === 3 && 'text-right')}>
                {t(`status.${s.status}`)}
              </span>
            ))}
          </div>
        </div>
      )}

      {order.amendments.length > 0 && !cancelled && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-cream/10 px-2.5 py-1 text-[0.78rem] font-semibold text-gold">
          <RefreshCw className="size-3.5" /> {t('tracker.modified')} {clock(order.amendments[order.amendments.length - 1].at)}
        </p>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn('mt-4 flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-[0.92rem] font-semibold', cancelled ? 'bg-paper/60' : 'bg-cream/10')}
      >
        <span>
          {linesCount(order.lines) === 1 ? t('tray.item') : t('tray.items', { n: linesCount(order.lines) })} · RM{order.total.toFixed(2)}
        </span>
        <ChevronDown className={cn('size-5 transition-transform', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className={cn('mt-2 rounded-xl p-3 text-[0.92rem]', cancelled ? 'bg-paper/60' : 'bg-cream text-ink')}>
              <ReceiptLines lines={order.lines} />
              {order.note && <p className="mt-2 border-t border-dashed border-line-2 pt-2 text-muted">“{order.note}”</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {cancelled && (
        <span className="pointer-events-none absolute right-4 top-1/2 -rotate-12 rounded-lg border-4 border-red/70 px-3 py-1 font-display text-[1.4rem] font-extrabold uppercase tracking-wider text-red/70">
          {t('status.cancelled')}
        </span>
      )}
    </div>
  )
}

// ───────── Small status pill (kitchen pushes) ─────────
const PILL: Record<string, { icon: typeof Receipt; cls: string }> = {
  preparing: { icon: ChefHat, cls: 'bg-blue-soft text-blue' },
  ready: { icon: Bell, cls: 'bg-green-soft text-green' },
  completed: { icon: UtensilsCrossed, cls: 'bg-cream-2 text-ink-2' },
  cancelled: { icon: RotateCcw, cls: 'bg-red-soft text-red' },
  new: { icon: Receipt, cls: 'bg-cream-2 text-ink-2' },
}

function StatusPill({ orderId, status, at }: { orderId: string; status: OrderStatus; at: number }) {
  const t = useT()
  const order = useOrders((s) => s.orders.find((o) => o.id === orderId))
  const P = PILL[status] ?? PILL.new
  return (
    <button
      type="button"
      onClick={() => document.getElementById(`tracker-${orderId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
      className={cn('inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-[0.9rem] font-bold', P.cls)}
    >
      <P.icon className="size-4" />
      {t(`status.${status}`)} · {order?.number} · <span className="font-medium opacity-75">{clock(at)}</span>
    </button>
  )
}

// ───────── Staff called ─────────
function StaffCard({ callId }: { callId: string }) {
  const t = useT()
  const call = useOrders((s) => s.staffCalls.find((c) => c.id === callId))
  const table = useChat((s) => s.table)
  const ack = call?.acknowledged
  return (
    <div className={cn('flex items-center gap-3 rounded-[22px] p-4', ack ? 'bg-green-soft' : 'bg-gold-soft')}>
      <span className={cn('relative grid size-11 shrink-0 place-items-center rounded-full', ack ? 'bg-green text-white' : 'bg-gold text-ink')}>
        {!ack && <span className="absolute inset-0 animate-pulse-ring rounded-full bg-gold" />}
        {ack ? <Check className="relative size-5" strokeWidth={3} /> : <Hand className="relative size-5 animate-bob" />}
      </span>
      <div>
        <p className="font-semibold leading-snug">{t('staff.called')}</p>
        <p className="text-[0.9rem] text-ink-2">
          {t('table')} {table}
          {call && ` · ${clock(call.at)}`}
        </p>
      </div>
    </div>
  )
}

// ───────── Error with retry ─────────
function ErrorBlock({ messageId, submit }: { messageId: string; submit?: boolean }) {
  const t = useT()
  const retry = useChat((s) => s.retry)
  return (
    <div className="flex items-center gap-3 rounded-[22px] border border-red/25 bg-red-soft p-3.5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-paper text-red">
        <WifiOff className="size-5" />
      </span>
      <p className="flex-1 text-[0.95rem] font-medium text-ink-2">{submit ? t('error.notSent') : t('error.safe')}</p>
      <button type="button" onClick={() => void retry(messageId)} className="min-h-11 rounded-full bg-red px-4 font-bold text-white active:scale-95">
        {t('error.retry')}
      </button>
    </div>
  )
}

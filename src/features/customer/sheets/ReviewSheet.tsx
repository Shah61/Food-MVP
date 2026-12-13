import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChefHat, LoaderCircle, Pencil, ShoppingBag } from 'lucide-react'
import type { LineItem } from '@/data/types'
import { cn } from '@/lib/cn'
import { Sheet } from '@/components/ui/Sheet'
import { FoodImage, Price, Stepper } from '@/components/ui/primitives'
import { lineDetails, lineTitle, lineTotal, linesCount, linesTotal } from '@/lib/pricing'
import { useCart } from '@/store/cart'
import { useChat } from '@/store/chat'
import { useOrders } from '@/store/orders'
import { useSettings, useT } from '@/store/settings'
import { useUi } from '@/store/ui'
import { toast } from '@/store/toasts'

export function ReviewSheet() {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const open = useUi((u) => u.sheet === 'review')
  const close = useUi((u) => u.closeSheet)
  const openItem = useUi((u) => u.openItem)
  const openSheet = useUi((u) => u.openSheet)
  const liveLines = useCart((s) => s.lines)
  const liveNote = useCart((s) => s.note)
  const setNote = useCart((s) => s.setNote)
  const liveEditing = useCart((s) => s.editingOrderId)
  // Sending empties the order before the sheet has slid away. Hold what was sent on screen
  // until it's gone, so the guest sees their order leave, not a flash of "Nothing here yet".
  const [held, setHeld] = useState<{ lines: LineItem[]; note: string; editing: string | null; state: 'sending' | 'sent' | 'done' } | null>(null)
  useEffect(() => {
    if (open) setHeld(null)
  }, [open])
  const lines = held?.lines ?? liveLines
  const note = held?.note ?? liveNote
  const editing = held ? held.editing : liveEditing
  const update = useCart((s) => s.update)
  const remove = useCart((s) => s.remove)
  const finishEdit = useCart((s) => s.finishEdit)
  const table = useChat((s) => s.table)
  const submitting = useChat((s) => s.submitting)
  const submit = useChat((s) => s.submitOrder)
  const editingOrder = useOrders((s) => s.orders.find((o) => o.id === editing))

  const count = linesCount(lines)
  const total = linesTotal(lines)

  const footer = lines.length ? (
    <div className="space-y-2">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[0.82rem] font-semibold uppercase tracking-wide text-muted">
            {t('review.total')} · {count === 1 ? t('tray.item') : t('tray.items', { n: count })}
          </p>
          <p className="text-[0.78rem] text-faint">{t('review.sst')}</p>
        </div>
        <Price value={total} className="text-[1.9rem]" />
      </div>
      <button
        type="button"
        data-sheet-submit
        disabled={submitting || !!held}
        onClick={async () => {
          const sending = { lines: liveLines, note: liveNote, editing: liveEditing ?? null }
          setHeld({ ...sending, state: 'sending' })
          const sent = await submit()
          // Green only when the kitchen really has it. A refused or unchanged update keeps its items while the
          // sheet closes; a failed send leaves the order in place, so the sheet shows it live again.
          setHeld(sent ? { ...sending, state: 'sent' } : useCart.getState().lines.length ? null : { ...sending, state: 'done' })
          close()
        }}
        className={cn(
          'flex min-h-[3.75rem] w-full items-center justify-center gap-2 rounded-2xl text-[1.12rem] font-bold text-white transition active:scale-[0.98]',
          held?.state === 'sent' ? 'bg-green' : 'bg-red hover:bg-red-dark disabled:opacity-80',
        )}
      >
        {held?.state === 'sent' ? (
          <Check className="size-5" strokeWidth={3} />
        ) : submitting || held?.state === 'sending' ? (
          <LoaderCircle className="size-5 animate-spin" />
        ) : (
          <ChefHat className="size-5" />
        )}
        {held?.state === 'sent'
          ? t('toast.sent')
          : submitting || held?.state === 'sending'
            ? t('review.sending')
            : editing
              ? t('review.sendUpdate')
              : t('review.send')}
      </button>
      <p className="text-center text-[0.82rem] text-muted [@media(max-height:700px)]:hidden">{t('review.payNote')}</p>
    </div>
  ) : undefined

  return (
    <Sheet
      open={open}
      onClose={close}
      closeLabel={t('close')}
      title={t('review.title')}
      subtitle={
        <span>
          {t('table')} {table} · {t('dineIn')}
          {editingOrder && <span className="ml-2 rounded-full bg-amber-soft px-2 py-0.5 text-[0.8rem] font-bold text-amber">{t('tray.editing', { num: editingOrder.number })}</span>}
        </span>
      }
      footer={footer}
    >
      {!lines.length ? (
        <div className="flex flex-col items-center px-8 pb-12 pt-6 text-center">
          <span className="grid size-20 place-items-center rounded-full bg-cream-2 text-faint">
            <ShoppingBag className="size-9" />
          </span>
          <p className="mt-4 font-display text-[1.3rem] font-bold">{t('review.empty')}</p>
          <p className="mt-1 text-muted">{t('review.emptySub')}</p>
          <button type="button" onClick={() => openSheet('menu')} className="mt-5 min-h-12 rounded-full bg-ink px-5 font-bold text-cream">
            {t('welcome.browseCta')}
          </button>
        </div>
      ) : (
        <div className="px-5 pb-5">
          <ul className="divide-y divide-dashed divide-line-2 rounded-[22px] bg-paper px-4 ring-1 ring-line">
            <AnimatePresence initial={false}>
              {lines.map((l) => (
                <motion.li key={l.id} layout exit={{ opacity: 0, height: 0 }} className="py-3.5">
                  <div className="flex gap-3">
                    <FoodImage productId={l.productId} className="size-16 shrink-0 rounded-2xl" imgClassName="p-1" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold leading-snug [overflow-wrap:anywhere]">{lineTitle(l, lang)}</p>
                      {lineDetails(l, lang).length > 0 && <p className="mt-0.5 text-[0.88rem] leading-snug text-muted">{lineDetails(l, lang).join(' · ')}</p>}
                      <Price value={lineTotal(l)} className="mt-1 block text-[1.05rem]" />
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <Stepper
                      value={l.qty}
                      min={1}
                      size="sm"
                      onChange={(n) => update(l.id, { quantity: n })}
                      labels={{ dec: t('a11y.less'), inc: t('a11y.more'), remove: t('review.remove') }}
                      onRemove={() => {
                        const snap = useCart.getState().snapshot()
                        remove(l.id)
                        toast({ tone: 'info', text: t('toast.removed'), sub: lineTitle(l, lang), action: { label: t('toast.undo'), run: () => useCart.getState().restore(snap) } })
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => openItem({ productId: l.productId, lineId: l.id })}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-paper px-4 text-[0.92rem] font-semibold text-ink-2 transition hover:bg-cream-2 active:scale-95"
                    >
                      <Pencil className="size-4" /> {t('review.edit')}
                    </button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          <label className="mt-4 block">
            <span className="mb-1.5 block text-[0.95rem] font-semibold text-ink-2">{t('review.note')}</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder={t('review.notePh')}
              className="w-full resize-none rounded-2xl border border-line bg-paper px-4 py-3 text-[1rem] outline-none placeholder:text-faint focus:border-line-2"
            />
          </label>

          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => openSheet('menu')} className="min-h-11 rounded-full border border-line-2 bg-paper px-4 font-semibold">
              + {t('review.addMore')}
            </button>
            {editing ? (
              <button type="button" onClick={() => { finishEdit(); close() }} className="min-h-11 rounded-full px-4 font-semibold text-red">
                {t('review.discard')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const snap = useCart.getState().snapshot()
                  useCart.getState().clear()
                  toast({ tone: 'info', text: t('toast.removed'), action: { label: t('toast.undo'), run: () => useCart.getState().restore(snap) } })
                }}
                className="min-h-11 rounded-full px-4 font-semibold text-red"
              >
                {t('review.clear')}
              </button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  )
}

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, ChefHat, ChevronRight, Mic, Square } from 'lucide-react'
import { FoodImage, Price } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { linesCount } from '@/lib/pricing'
import { orderTotal } from '@/lib/deals'
import { listen, speechSupported, stopSpeaking } from '@/lib/speech'
import { useCart } from '@/store/cart'
import { etaMinutes, useChat } from '@/store/chat'
import { ordersForSession, useOrders } from '@/store/orders'
import { useSettings, useT } from '@/store/settings'
import { useUi } from '@/store/ui'
import { toast } from '@/store/toasts'
import type { StringKey } from '@/i18n/strings'
import { HANDS_FREE } from '@/lib/mode'

function Suggestions() {
  const messages = useChat((s) => s.messages)
  const thinking = useChat((s) => s.thinking)
  const send = useChat((s) => s.send)
  const last = messages[messages.length - 1]
  const chips = last?.role === 'assistant' ? last.suggestions : undefined
  return (
    <AnimatePresence initial={false}>
      {chips?.length && !thinking ? (
        <motion.div
          key={last.id}
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="-mx-3 overflow-hidden"
        >
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-3 pb-0.5">
            {chips.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => void send(c.say, 'tap')}
                className="min-h-11 shrink-0 rounded-full border border-line-2 bg-paper px-4 text-[0.95rem] font-semibold text-ink shadow-card transition active:scale-95"
              >
                {c.label}
              </button>
            ))}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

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

  if (!lines.length && active) {
    const dot = active.status === 'ready' ? 'bg-green' : active.status === 'preparing' ? 'bg-blue' : 'bg-gold'
    return (
      <button
        type="button"
        onClick={() => document.getElementById(`tracker-${active.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
        className="@container w-full rounded-2xl border border-line bg-paper text-left shadow-card"
      >
        <span className="flex min-h-14 w-full items-center gap-3 px-4">
        <span className="relative flex size-3">
          <span className={cn('absolute inline-flex size-full animate-ping rounded-full opacity-60', dot)} />
          <span className={cn('relative inline-flex size-3 rounded-full', dot)} />
        </span>
        <span className="min-w-0 flex-1 font-semibold">
          {t('tracker.order')} <span className="font-mono">{active.number}</span> · {t(`status.${active.status}` as StringKey)}
        </span>
        {active.status !== 'ready' && <span className="shrink-0 text-[0.9rem] text-muted @max-[20rem]:hidden">{t('tracker.eta', { n: etaMinutes(active) })}</span>}
        <ChefHat className="size-5 shrink-0 text-muted" />
        </span>
      </button>
    )
  }
  if (!lines.length) return null

  const count = linesCount(lines)
  const thumbs = [...new Set(lines.map((l) => l.productId))].slice(-1)
  return (
    <motion.button
      type="button"
      onClick={() => !HANDS_FREE && openSheet('review')}
      disabled={HANDS_FREE}
      initial={{ y: 30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="@container w-full rounded-[22px] bg-ink text-left text-cream shadow-float"
    >
      <span className="flex min-h-[4rem] w-full items-center gap-3 py-2 pl-2 pr-2 @max-[20rem]:pl-4">
      <motion.div key={version} id="tray-target" className="flex -space-x-3 pl-0.5 @max-[20rem]:hidden" animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 0.4 }}>
        {thumbs.map((id) => (
          <FoodImage key={id} productId={id} className="size-11 rounded-full bg-paper ring-2 ring-ink" plate={false} imgClassName="p-0.5" />
        ))}
      </motion.div>
      <div className="shrink-0 whitespace-nowrap leading-tight">
        <p className="text-[0.85rem] text-cream/65">
          {editingOrder ? t('tray.editing', { num: editingOrder.number }) : count === 1 ? t('tray.item') : t('tray.items', { n: count })}
        </p>
        <Price value={orderTotal(lines, deals)} className="text-[1.3rem]" />
      </div>
      {!HANDS_FREE && (
        <span className={cn('ml-auto inline-flex min-h-12 min-w-0 flex-1 items-center justify-center gap-1 rounded-2xl px-3 text-[1rem] font-bold', editingOrder ? 'bg-gold text-ink' : 'bg-red text-white')}>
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
  const lang = useSettings((s) => s.lang)
  const draft = useChat((s) => s.draft)
  const setDraft = useChat((s) => s.setDraft)
  const send = useChat((s) => s.send)
  const thinking = useChat((s) => s.thinking)
  const micRequest = useUi((u) => u.micRequest)
  const [listening, setListening] = useState(false)
  const stopRef = useRef<() => void>(() => {})
  const taRef = useRef<HTMLTextAreaElement>(null)
  const viaVoice = useRef(false)

  // Auto-grow the textarea.
  useEffect(() => {
    const el = taRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 132) + 'px'
  }, [draft])

  const startListening = () => {
    if (!speechSupported()) {
      toast({ tone: 'warning', text: t('composer.micUnsupported') })
      return
    }
    stopSpeaking()
    setListening(true)
    viaVoice.current = true
    stopRef.current = listen(lang, {
      onInterim: (txt) => setDraft(txt),
      onFinal: (txt) => {
        setDraft('')
        void send(txt, 'voice')
      },
      onEnd: () => setListening(false),
      onError: (e) => {
        setListening(false)
        if (e !== 'no-speech' && e !== 'aborted') toast({ tone: 'warning', text: t('composer.micUnsupported') })
      },
    })
  }

  useEffect(() => {
    if (micRequest > 0) startListening()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [micRequest])

  const submit = () => {
    if (!draft.trim()) return
    void send(draft, viaVoice.current ? 'voice' : 'text')
    viaVoice.current = false
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className={cn(
        'flex items-end gap-2 rounded-[28px] border bg-paper p-1.5 pl-4 shadow-card transition-colors',
        listening ? 'border-red ring-4 ring-red/15' : 'border-line focus-within:border-ink/40 focus-within:ring-4 focus-within:ring-gold/35',
      )}
    >
      <label htmlFor="composer" className="sr-only">
        {t('composer.placeholder')}
      </label>
      <textarea
        id="composer"
        ref={taRef}
        rows={1}
        value={draft}
        onChange={(e) => {
          viaVoice.current = false
          setDraft(e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
        placeholder={listening ? t('composer.listening') : t('composer.placeholder')}
        className="max-h-[8.25rem] min-h-12 flex-1 resize-none bg-transparent py-3 text-[1.06rem] leading-6 text-ink outline-none placeholder:text-faint focus-visible:outline-none"
        enterKeyHint="send"
      />
      {listening ? (
        <button
          type="button"
          onClick={() => stopRef.current()}
          aria-label={t('composer.stop')}
          className="relative grid size-12 shrink-0 place-items-center rounded-full bg-red text-white"
        >
          <span className="absolute inset-0 animate-pulse-ring rounded-full bg-red" />
          <Square className="relative size-4 fill-current" />
        </button>
      ) : draft.trim() ? (
        <button
          type="submit"
          data-send
          disabled={thinking}
          aria-label={t('composer.send')}
          className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-cream transition active:scale-90 disabled:opacity-50"
        >
          <ArrowUp className="size-6" strokeWidth={2.6} />
        </button>
      ) : (
        <button
          type="button"
          onClick={startListening}
          aria-label={t('composer.mic')}
          className="grid size-12 shrink-0 place-items-center rounded-full bg-red text-white shadow-[0_6px_14px_-6px_rgb(218_41_28/0.8)] transition active:scale-90"
        >
          <Mic className="size-6" strokeWidth={2.4} />
        </button>
      )}
    </form>
  )
}

export function Dock() {
  return (
    <div className="z-20 shrink-0 border-t border-line bg-cream">
      <div className="mx-auto max-w-[560px] space-y-2 px-3 pb-[max(env(safe-area-inset-bottom),12px)] pt-2.5">
        <Suggestions />
        <OrderTray />
        <Composer />
      </div>
    </div>
  )
}

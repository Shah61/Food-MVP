import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { agent } from '@/ai/agent'
import { AgentHttpError } from '@/ai/openrouter/openRouterAgent'
import { menuChips, say, stockList } from '@/ai/copy'
import { soundsLikeFood } from '@/ai/mock/mockAgent'
import { detectLanguage } from '@/ai/mock/language'
import type { AgentContext, ChatMessage, ChoiceOption, OrderChange, ToolCall, UIBlock } from '@/ai/types'
import type { AppliedDeal, Lang, LineItem } from '@/data/types'
import { RESTAURANT } from '@/data/menu'
import { buzz, uid, sleep } from '@/lib/id'
import { linesCount, moneyShort } from '@/lib/pricing'
import { stockProblems } from '@/lib/stock'
import { secureId } from '@/lib/api'
import { loadCatalog } from '@/data/catalogSync'
import { DEAL_MAP, activeDeals, fitFor, fittingDeals, orderTotal } from '@/lib/deals'
import { orderService } from '@/services/remoteOrderService'
import { OrderError, type Order, type OrderStatus, type PayMethod, type Payment, type StaffCall } from '@/services/orderTypes'
import { HANDS_FREE } from '@/lib/mode'
import { finishQuestion, itemQuestion } from '@/lib/itemQuestion'
import { translate } from '@/i18n/strings'
import { editHasChanges, useCart } from './cart'
import { ordersForSession, useOrders } from './orders'
import { useSettings } from './settings'
import { toast } from './toasts'

interface ChatState {
  sessionId: string
  table: string
  messages: ChatMessage[]
  thinking: boolean
  submitting: boolean
  draft: string
  lastStatuses: Record<string, OrderStatus>
  ackedStaff: string[]
  setTable: (t: string) => void
  setDraft: (d: string) => void
  send: (text: string, source?: ChatMessage['source']) => Promise<void>
  choose: (messageId: string, optionId: string) => Promise<void>
  /** Resolves true once the kitchen has the new order or the update. */
  submitOrder: (payment?: Payment) => Promise<boolean>
  /** Mock payment in progress (hands-free checkout). */
  paying: boolean
  /** Yes on the confirm card: open the payment step. No AI call. */
  confirmReview: (messageId: string) => void
  /** No on the confirm card: collapse it and let the guest keep talking. No AI call. */
  declineReview: (messageId: string) => void
  /** Mock payment, then the order goes to the kitchen. */
  payOrder: (method: PayMethod) => Promise<void>
  /** Yes on a deal card (or typed yes): apply the deal if it still fits. No AI call. */
  acceptDeal: (messageId: string) => void
  /** No on a deal card: keep items as they are, never offer it again for them. No AI call. */
  rejectDeal: (messageId: string) => void
  retry: (messageId: string) => Promise<void>
  syncOrders: (orders: Order[], staff: StaffCall[]) => void
  reset: () => void
}

const lang = () => useSettings.getState().lang

function myOrders(): Order[] {
  return ordersForSession(useOrders.getState().orders, useChat.getState().sessionId)
}

export function etaMinutes(order: Order) {
  return RESTAURANT.baseEtaMinutes + Math.min(6, Math.floor(linesCount(order.lines) / 2))
}

/**
 * The order just before the AI's latest change, so "undo" / "cancel that" puts it back exactly.
 * Only offered right after that change: not after a reply that changed nothing (a question, a card),
 * and not after the guest changed the order by hand.
 */
let lastChange: { before: { lines: LineItem[]; deals: AppliedDeal[] }; after: string } | null = null
const cartKey = (lines: LineItem[], deals: AppliedDeal[]) => JSON.stringify([lines, deals])
function rememberChange(before: { lines: LineItem[]; deals: AppliedDeal[] }) {
  const { lines, deals } = useCart.getState()
  lastChange = { before, after: cartKey(lines, deals) }
}
function undoSnapshot(): { lines: LineItem[]; deals: AppliedDeal[] } | undefined {
  const { lines, deals } = useCart.getState()
  return lastChange && lastChange.after === cartKey(lines, deals) ? lastChange.before : undefined
}
/** What changed between two versions of the order, as the change card shows it. */
function diffLines(prev: LineItem[], next: LineItem[]): OrderChange[] {
  const out: OrderChange[] = []
  for (const l of prev) {
    const n = next.find((x) => x.id === l.id)
    if (!n) out.push({ kind: 'removed', line: l, qty: l.qty })
    else if (JSON.stringify(n) !== JSON.stringify(l)) out.push({ kind: 'changed', before: l, line: n, qty: n.qty })
  }
  for (const n of next) if (!prev.some((l) => l.id === n.id)) out.push({ kind: 'added', line: n, qty: n.qty })
  return out
}

function buildContext(): AgentContext {
  const { messages, table, sessionId } = useChat.getState()
  const cart = useCart.getState()
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant')
  const choices = lastAssistant?.blocks.find((b): b is Extract<UIBlock, { type: 'choices' }> => b.type === 'choices')
  return {
    lang: lang(),
    table,
    sessionId,
    cart: { lines: cart.lines, editingOrderId: cart.editingOrderId, total: orderTotal(cart.lines, cart.deals), deals: cart.deals, declinedDeals: cart.declinedDeals, openOffers: messages.flatMap((m) => m.blocks.flatMap((b) => (b.type === 'deal' && b.state === 'offer' ? [b.dealId] : []))) },
    orders: myOrders(),
    history: messages,
    awaitingPayment: messages.some((m) => m.blocks.some((b) => b.type === 'review' && b.stage === 'pay' && !b.submittedOrderId)),
    pendingChoices: choices && !choices.selected ? choices.options : undefined,
    undo: undoSnapshot(),
    now: Date.now(),
  }
}

function push(msg: Omit<ChatMessage, 'id' | 'at'>): ChatMessage {
  const m: ChatMessage = { id: uid('m_'), at: Date.now(), ...msg }
  useChat.setState((s) => ({ messages: [...s.messages, m] }))
  return m
}

function patchMessage(id: string, fn: (m: ChatMessage) => ChatMessage): void {
  useChat.setState((s) => ({ messages: s.messages.map((m) => (m.id === id ? fn(m) : m)) }))
}

/** Runs the agent's tool calls against the cart / order service. */
async function execute(calls: ToolCall[], l: Lang): Promise<{ blocks: UIBlock[]; changes: OrderChange[]; notes: string[] }> {
  const cart = useCart.getState()
  const blocks: UIBlock[] = []
  const changes: OrderChange[] = []
  const notes: string[] = []

  for (const c of calls) {
    switch (c.name) {
      case 'add_to_order':
        changes.push(cart.add(c.args))
        break
      case 'update_order_item': {
        const ch = cart.update(c.args.lineId, c.args.patch, c.args.units)
        if (ch) changes.push(ch)
        break
      }
      case 'remove_from_order': {
        const ch = cart.remove(c.args.lineId, c.args.quantity)
        if (ch) changes.push(ch)
        break
      }
      case 'clear_order':
        changes.push(...cart.clear())
        if (useCart.getState().editingOrderId) useCart.getState().finishEdit()
        break
      case 'show_products':
        blocks.push({ type: 'products', layout: c.args.layout ?? 'carousel', ...c.args })
        break
      case 'show_menu':
        blocks.push({ type: 'menu', category: c.args.category })
        break
      case 'show_combos':
        blocks.push({ type: 'combos', ...c.args })
        break
      case 'show_choices':
      case 'ask_which':
        blocks.push({ type: 'choices', options: c.args.options })
        break
      case 'undo_last_change': {
        const snap = undoSnapshot()
        if (!snap) break
        changes.push(...diffLines(useCart.getState().lines, snap.lines))
        useCart.setState({ lines: snap.lines, deals: snap.deals, version: useCart.getState().version + 1 })
        break
      }
      case 'ask_item': {
        // The AI chose to ask; buttons and prices come from menu data. Nothing missing: just add it.
        const q = itemQuestion(c.args, l)
        if (q) blocks.push({ type: 'choices', ...q })
        else changes.push(cart.add(c.args))
        break
      }
      case 'show_order_review':
        // An empty summary is just a dashed "Nothing here yet" box: never show one.
        if (useCart.getState().lines.length) blocks.push({ type: 'review' })
        break
      case 'show_order_status': {
        const id = c.args.orderId ?? myOrders()[0]?.id
        if (id) blocks.push({ type: 'tracker', orderId: id })
        break
      }
      case 'edit_submitted_order': {
        const o = useOrders.getState().orders.find((x) => x.id === c.args.orderId)
        if (o?.status === 'new' && useCart.getState().editingOrderId !== o.id) useCart.getState().loadOrder(o)
        break
      }
      case 'cancel_submitted_order': {
        const o = useOrders.getState().orders.find((x) => x.id === c.args.orderId)
        if (!o) break
        // This reply tells the guest it's cancelled, so the status sync mustn't announce it a second time.
        // The order store updates before `cancel` resolves, so mark it as known first and undo that if it fails.
        const known = useChat.getState().lastStatuses[o.id]
        const setKnown = (status?: OrderStatus) =>
          useChat.setState((s) => {
            const next = { ...s.lastStatuses }
            if (status) next[o.id] = status
            else delete next[o.id]
            return { lastStatuses: next }
          })
        setKnown('cancelled')
        try {
          await orderService.cancel(o.id)
          if (useCart.getState().editingOrderId === o.id) useCart.getState().finishEdit()
          notes.push(say(l, 'cancelled', o.number))
          blocks.push({ type: 'tracker', orderId: o.id })
        } catch (e) {
          setKnown(known)
          if (e instanceof OrderError && e.code === 'too_late') {
            notes.push(say(l, 'cannotCancel', o.number))
            blocks.push({ type: 'tracker', orderId: o.id })
          } else throw e
        }
        break
      }
      case 'call_staff': {
        const { table, sessionId } = useChat.getState()
        const call = await orderService.callStaff(table, sessionId, c.args.reason)
        blocks.push({ type: 'staff', callId: call.id })
        notes.push(say(l, 'staffCalled'))
        break
      }
      case 'offer_deal': {
        const cart = useCart.getState()
        const fit = fitFor(c.args.dealId, cart.lines, cart.deals)
        // Code has the last word on price: a deal that doesn't fit or isn't cheaper never shows.
        if (fit && !blocks.some((b) => b.type === 'deal' && b.dealId === fit.deal.id)) {
          blocks.push({ type: 'deal', dealId: fit.deal.id, lineIds: fit.lineIds, saving: fit.saving, state: 'offer' })
        }
        break
      }
      case 'accept_deal': {
        // Typed yes: apply only a deal whose card the guest has seen; otherwise show the card first.
        const offered = [...useChat.getState().messages]
          .reverse()
          .find((m) => m.blocks.some((b) => b.type === 'deal' && b.dealId === c.args.dealId && b.state === 'offer'))
        if (offered) useChat.getState().acceptDeal(offered.id)
        else {
          const cart = useCart.getState()
          const fit = fitFor(c.args.dealId, cart.lines, cart.deals)
          // Turned down earlier, now asked for in words ("ok la, take the deal"): they've seen the card, so apply it.
          const declined = (cart.declinedDeals ?? []).some((k) => k === c.args.dealId || k.startsWith(`${c.args.dealId}@`))
          if (fit && declined) {
            cart.applyDeal({ dealId: fit.deal.id, lineIds: fit.lineIds })
            blocks.push({ type: 'deal', dealId: fit.deal.id, lineIds: fit.lineIds, saving: fit.saving, state: 'accepted' })
          } else if (fit) blocks.push({ type: 'deal', dealId: fit.deal.id, lineIds: fit.lineIds, saving: fit.saving, state: 'offer' })
        }
        break
      }
      case 'submit_order':
        // Handled in respondTo after the reply is shown, and only once the guest has seen the review.
        break
      case 'select_option':
        break
    }
  }
  return { blocks, changes, notes }
}

function changesBlock(changes: OrderChange[]): UIBlock[] {
  if (!changes.length) return []
  const { lines, editingOrderId, deals } = useCart.getState()
  return [{ type: 'changes', changes, total: orderTotal(lines, deals), count: linesCount(lines), editingOrderId }]
}

/** The guest has seen an unsent order review in the last few assistant messages. */
function reviewRecentlyShown(): boolean {
  return useChat
    .getState()
    .messages.filter((m) => m.role === 'assistant')
    .slice(-4)
    .some((m) => m.blocks.some((b) => b.type === 'review' && !b.submittedOrderId && b.stage !== 'declined'))
}

/** How many of the latest assistant replies in a row only pointed back to the menu. */
function offTopicStreak(): number {
  let n = 0
  for (const m of [...useChat.getState().messages].reverse()) {
    if (m.role !== 'assistant') continue
    if (!m.offTopic) break
    n++
  }
  return n
}

/** After this many off-topic replies in a row, the paid model is skipped unless the message sounds like food. */
const OFF_TOPIC_LIMIT = 3

async function respondTo(text: string): Promise<void> {
  useChat.setState({ thinking: true })
  const ctx = buildContext()
  const canSubmit = reviewRecentlyShown()
  try {
    if (agent.name !== 'mock' && offTopicStreak() >= OFF_TOPIC_LIMIT && !soundsLikeFood(text, ctx)) {
      const l = detectLanguage(text, ctx.lang).lang
      await sleep(350)
      lastChange = null
      push({ role: 'assistant', text: say(l, 'offTopic'), lang: l, blocks: [], suggestions: menuChips(l), offTopic: true })
      return
    }
    const reply = await agent.respond({ text }, ctx)

    // Language follows the conversation automatically; there is no manual selection.
    if (reply.lang !== useSettings.getState().lang) {
      useSettings.getState().setLang(reply.lang)
    }

    const select = reply.toolCalls.find((t) => t.name === 'select_option')
    if (select && select.name === 'select_option') {
      const last = [...useChat.getState().messages].reverse().find((m) => m.role === 'assistant')
      useChat.setState({ thinking: false })
      if (last) await runChoice(last.id, select.args.optionId, false)
      return
    }

    const before = { lines: useCart.getState().lines, deals: useCart.getState().deals }
    const { blocks, changes, notes } = await execute(reply.toolCalls, reply.lang)
    if (changes.length) rememberChange(before)
    else lastChange = null
    const wantsSubmit = reply.toolCalls.some((t) => t.name === 'submit_order') && useCart.getState().lines.length > 0
    if (wantsSubmit && HANDS_FREE) {
      // Confirmed after seeing the summary: payment step. Not seen yet: show the Yes/No summary first.
      const stage = canSubmit ? 'pay' : 'confirm'
      const i = blocks.findIndex((b) => b.type === 'review')
      if (i >= 0) blocks[i] = { type: 'review', stage }
      else blocks.push({ type: 'review', stage })
    } else if (wantsSubmit && !canSubmit && !blocks.some((b) => b.type === 'review')) {
      // Asked to send before the guest saw the summary: show it instead, so they confirm with a tap.
      blocks.push({ type: 'review' })
    }
    // After any order change, ask "Is that all?" unless a question or the summary is already up.
    if (HANDS_FREE && changes.length && useCart.getState().lines.length && !blocks.some((b) => b.type === 'choices' || b.type === 'review')) {
      blocks.push({ type: 'choices', ...finishQuestion(reply.lang) })
    }
    const textOut = [reply.text, ...notes.filter((n) => !reply.text.includes(n))].filter(Boolean).join(' ')
    push({ role: 'assistant', text: textOut, lang: reply.lang, blocks: [...changesBlock(changes), ...blocks], suggestions: reply.suggestions, usage: reply.usage, offTopic: reply.offTopic })

    // The AI sends the order itself once the guest confirms the review it showed.
    if (wantsSubmit && canSubmit && !HANDS_FREE) {
      useChat.setState({ thinking: false })
      await useChat.getState().submitOrder()
    }
  } catch (err) {
    console.error(err)
    if (err instanceof AgentHttpError) toast({ tone: 'error', text: err.message })
    push({ role: 'assistant', text: say(ctx.lang, 'aiFailed'), lang: ctx.lang, blocks: [{ type: 'error', retryText: text }] })
  } finally {
    useChat.setState({ thinking: false })
  }
}

async function runChoice(messageId: string, optionId: string, echo = true): Promise<void> {
  const msg: ChatMessage | undefined = useChat.getState().messages.find((m: ChatMessage) => m.id === messageId)
  // A reply can hold several questions (fries size and Coke size): use the one with this button.
  const block = msg?.blocks.find((b): b is Extract<UIBlock, { type: 'choices' }> => b.type === 'choices' && b.options.some((o) => o.id === optionId))
  const option: ChoiceOption | undefined = block?.options.find((o) => o.id === optionId)
  if (!msg || !block || !option || block.selected) return

  patchMessage(messageId, (m) => ({
    ...m,
    blocks: m.blocks.map((b) => (b === block ? { ...b, selected: optionId } : b)),
  }))
  if (echo) push({ role: 'user', text: option.label, blocks: [], source: 'tap' })

  if (option.say) return respondTo(option.say)

  const l = msg.lang ?? lang()
  useChat.setState({ thinking: true })
  await sleep(350)
  try {
    const before = { lines: useCart.getState().lines, deals: useCart.getState().deals }
    const { blocks, changes, notes } = await execute(option.actions ?? [], l)
    if (option.next) {
      // Meal picked without side/drink: ask that next (it adds the meal), or add it if nothing's missing.
      const q = itemQuestion(option.next, l)
      if (q) blocks.push({ type: 'choices', ...q })
      else changes.push(useCart.getState().add(option.next))
    }
    if (changes.length) rememberChange(before)
    else lastChange = null
    // Taps skip the AI, so the deal safety net runs here: a checked cheaper deal gets its Yes / No card.
    if (HANDS_FREE && changes.length) {
      const cart = useCart.getState()
      const open = useChat.getState().messages.flatMap((m) => m.blocks.flatMap((b) => (b.type === 'deal' && b.state === 'offer' ? [b.dealId] : [])))
      const best = fittingDeals(cart.lines, cart.deals, [...cart.declinedDeals, ...open])[0]
      if (best) blocks.push({ type: 'deal', dealId: best.deal.id, lineIds: best.lineIds, saving: best.saving, state: 'offer' })
    }
    // Other questions from the same reply still open? Let the guest answer those before "Is that all?".
    const openElsewhere = useChat.getState().messages.some((m) => m.blocks.some((b) => b.type === 'choices' && !b.selected && b !== block && !b.options[0]?.id.startsWith('f_') && m.at >= msg.at))
    if (HANDS_FREE && !openElsewhere && (option.then === 'finish' || changes.length) && useCart.getState().lines.length && !blocks.some((b) => b.type === 'choices' || b.type === 'review')) {
      blocks.push({ type: 'choices', ...finishQuestion(l) })
    }
    const text = [option.reply, ...notes].filter(Boolean).join(' ')
    push({ role: 'assistant', text, lang: l, blocks: [...changesBlock(changes), ...blocks] })
    if (option.focus) setTimeout(() => document.querySelector<HTMLTextAreaElement>('#composer')?.focus(), 50)
  } catch (err) {
    console.error(err)
    push({ role: 'assistant', text: say(l, 'aiFailed'), lang: l, blocks: [{ type: 'error' }] })
  } finally {
    useChat.setState({ thinking: false })
  }
}

/** Server rule for guest sessions: long and random, since it unlocks this visit's orders. */
export const VALID_SESSION = /^[A-Za-z0-9_-]{16,80}$/

const freshSession = () => ({
  sessionId: secureId('sess_'),
  messages: [] as ChatMessage[],
  thinking: false,
  submitting: false,
  draft: '',
  lastStatuses: {} as Record<string, OrderStatus>,
  ackedStaff: [] as string[],
})

export const useChat = create<ChatState>()(
  persist(
    (set, get) => ({
      ...freshSession(),
      table: '12',

      setTable: (table) => set({ table }),
      setDraft: (draft) => set({ draft }),

      send: async (raw, source = 'text') => {
        const text = raw.trim()
        if (!text || get().thinking) return
        push({ role: 'user', text, blocks: [], source })
        set({ draft: '' })
        await respondTo(text)
      },

      choose: (messageId, optionId) => runChoice(messageId, optionId, true),

      paying: false,

      confirmReview: (messageId) => {
        // Something ran out while they were ordering: say so before opening payment.
        const short = stockProblems(useCart.getState().lines)
        if (short.length) {
          const l = lang()
          patchMessage(messageId, (m) => ({ ...m, blocks: m.blocks.map((b) => (b.type === 'review' && !b.submittedOrderId ? { ...b, stage: 'declined' } : b)) }))
          push({ role: 'assistant', text: say(l, 'outOfStock', stockList(l, short)), lang: l, blocks: [] })
          return
        }
        patchMessage(messageId, (m) => ({ ...m, blocks: m.blocks.map((b) => (b.type === 'review' && !b.submittedOrderId ? { ...b, stage: 'pay' } : b)) }))
      },

      declineReview: (messageId) => {
        patchMessage(messageId, (m) => ({ ...m, blocks: m.blocks.map((b) => (b.type === 'review' && !b.submittedOrderId ? { ...b, stage: 'declined' } : b)) }))
        document.querySelector<HTMLTextAreaElement>('#composer')?.focus()
      },

      acceptDeal: (messageId) => {
        const msg = get().messages.find((m) => m.id === messageId)
        const block = msg?.blocks.find((b): b is Extract<UIBlock, { type: 'deal' }> => b.type === 'deal' && b.state === 'offer')
        if (!block) return
        const cart = useCart.getState()
        const fit = fitFor(block.dealId, cart.lines, cart.deals)
        if (fit) cart.applyDeal({ dealId: fit.deal.id, lineIds: fit.lineIds })
        patchMessage(messageId, (m) => ({
          ...m,
          blocks: m.blocks.map((b) => (b === block ? { ...b, state: fit ? 'accepted' : 'declined', saving: fit?.saving ?? b.saving, lineIds: fit?.lineIds ?? b.lineIds } : b)),
        }))
      },

      rejectDeal: (messageId) => {
        const msg = get().messages.find((m) => m.id === messageId)
        const block = msg?.blocks.find((b): b is Extract<UIBlock, { type: 'deal' }> => b.type === 'deal' && b.state === 'offer')
        if (!block) return
        useCart.getState().declineDeal({ dealId: block.dealId, lineIds: block.lineIds })
        patchMessage(messageId, (m) => ({ ...m, blocks: m.blocks.map((b) => (b === block ? { ...b, state: 'declined' } : b)) }))
      },

      payOrder: async (method) => {
        const { lines, deals } = useCart.getState()
        if (!lines.length || get().paying || get().submitting) return
        set({ paying: true })
        try {
          await sleep(1800)
          const payment: Payment = { method, amount: orderTotal(lines, deals), paidAt: Date.now(), ref: `MOCK-${uid('').slice(-6).toUpperCase()}` }
          set({ paying: false })
          await get().submitOrder(payment)
        } finally {
          set({ paying: false })
        }
      },

      submitOrder: async (payment) => {
        const cart = useCart.getState()
        if (!cart.lines.length || get().submitting) return false
        const l = lang()
        const { table, sessionId } = get()
        set({ submitting: true })
        try {
          if (cart.editingOrderId) {
            const orderId = cart.editingOrderId
            if (!editHasChanges(cart.snapshot())) {
              cart.finishEdit()
              push({ role: 'assistant', text: say(l, 'keptOrder'), lang: l, blocks: [{ type: 'tracker', orderId }] })
              return false
            }
            try {
              const o = await orderService.amend(orderId, cart.lines, cart.note)
              useCart.getState().finishEdit()
              markReviewsSubmitted(o.id)
              push({ role: 'assistant', text: say(l, 'amendSent', o.number), lang: l, blocks: [{ type: 'tracker', orderId: o.id }] })
              return true
            } catch (e) {
              if (e instanceof OrderError && e.code === 'too_late') {
                const o = useOrders.getState().orders.find((x) => x.id === orderId)
                useCart.getState().finishEdit()
                push({ role: 'assistant', text: say(l, 'amendRejected', o?.number ?? ''), lang: l, blocks: [{ type: 'tracker', orderId }] })
                return false
              }
              throw e
            }
          }
          const deals = activeDeals(cart.lines, cart.deals).fits.map((f) => ({ dealId: f.deal.id, name: DEAL_MAP[f.deal.id].name, saving: f.saving, lineIds: f.lineIds }))
          const order = await orderService.submit({ table, sessionId, lines: cart.lines, note: cart.note, lang: l, payment, deals, clientRef: cart.orderRef })
          set((s) => ({ lastStatuses: { ...s.lastStatuses, [order.id]: 'new' } }))
          useCart.getState().finishEdit()
          markReviewsSubmitted(order.id)
          push({ role: 'assistant', text: say(l, 'sent', order.number, etaMinutes(order)), lang: l, blocks: [{ type: 'tracker', orderId: order.id }] })
          return true
        } catch (e) {
          // The server has the last word on stock and prices.
          if (e instanceof OrderError && (e.code === 'out_of_stock' || e.code === 'price_changed' || e.code === 'unknown_item')) {
            await loadCatalog().catch(() => {})
            closeOpenReviews()
            if (e.code === 'price_changed') {
              const total = e.total ?? orderTotal(useCart.getState().lines, useCart.getState().deals)
              push({ role: 'assistant', text: say(l, 'priceChanged', moneyShort(total)), lang: l, blocks: [{ type: 'review', stage: 'confirm' }] })
            } else {
              const items = e.items?.length ? e.items : stockProblems(useCart.getState().lines)
              push({ role: 'assistant', text: say(l, 'outOfStock', stockList(l, items)), lang: l, blocks: [] })
            }
            return false
          }
          console.error(e)
          toast({ tone: 'error', text: translate(l, 'error.submit') })
          push({ role: 'assistant', text: say(l, 'submitFailed'), lang: l, blocks: [{ type: 'error', retrySubmit: true }] })
          return false
        } finally {
          set({ submitting: false })
        }
      },

      retry: async (messageId) => {
        const msg = get().messages.find((m) => m.id === messageId)
        const err = msg?.blocks.find((b): b is Extract<UIBlock, { type: 'error' }> => b.type === 'error')
        if (!msg || !err) return
        set((s) => ({ messages: s.messages.filter((m) => m.id !== messageId) }))
        if (err.retrySubmit) {
          await get().submitOrder()
          return
        }
        if (err.retryText) return respondTo(err.retryText)
      },

      syncOrders: (orders, staff) => {
        const { sessionId, lastStatuses, ackedStaff } = get()
        const mine = orders.filter((o) => o.sessionId === sessionId)
        const l = lang()
        const next = { ...lastStatuses }
        for (const o of mine) {
          const prev = lastStatuses[o.id]
          if (prev === o.status) continue
          next[o.id] = o.status
          if (!prev) continue
          const text =
            o.status === 'preparing' ? say(l, 'statusPreparing', o.number)
            : o.status === 'ready' ? say(l, 'statusReady', o.number)
            : o.status === 'completed' ? say(l, 'statusServed')
            : o.status === 'cancelled' ? say(l, 'statusCancelled', o.number)
            : null
          if (!text) continue
          push({ role: 'assistant', text, lang: l, blocks: [{ type: 'statusUpdate', orderId: o.id, status: o.status }] })
          if (o.status === 'ready') {
            toast({ tone: 'success', text: translate(l, 'status.ready'), sub: o.number, ttl: 5000 })
            buzz([120, 60, 120])
          }
          // If the kitchen started while the customer was editing, the edit can't be sent.
          const cart = useCart.getState()
          if (o.status !== 'new' && cart.editingOrderId === o.id) {
            cart.finishEdit()
            push({ role: 'assistant', text: say(l, 'amendRejected', o.number), lang: l, blocks: [] })
          }
        }
        const newAcks = staff.filter((c) => c.sessionId === sessionId && c.acknowledged && !ackedStaff.includes(c.id))
        newAcks.forEach(() => push({ role: 'assistant', text: say(l, 'staffComing'), lang: l, blocks: [] }))
        set({ lastStatuses: next, ackedStaff: [...ackedStaff, ...newAcks.map((c) => c.id)] })
      },

      reset: () => {
        useCart.getState().finishEdit()
        set({ ...freshSession() })
      },
    }),
    {
      name: 'mcd.chat.v1',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (s) => ({
        sessionId: s.sessionId,
        table: s.table,
        messages: s.messages,
        lastStatuses: s.lastStatuses,
        ackedStaff: s.ackedStaff,
      }),
    },
  ),
)

/** Fold any open order summary / payment card (its order needs another look). */
function closeOpenReviews(): void {
  useChat.setState((s) => ({
    messages: s.messages.map((m) =>
      m.blocks.some((b) => b.type === 'review' && !b.submittedOrderId && b.stage !== 'declined')
        ? { ...m, blocks: m.blocks.map((b) => (b.type === 'review' && !b.submittedOrderId ? { ...b, stage: 'declined' as const } : b)) }
        : m,
    ),
  }))
}

function markReviewsSubmitted(orderId: string): void {
  useChat.setState((s) => ({
    messages: s.messages.map((m) =>
      m.blocks.some((b) => b.type === 'review' && !b.submittedOrderId)
        ? { ...m, blocks: m.blocks.map((b) => (b.type === 'review' && !b.submittedOrderId ? { ...b, submittedOrderId: orderId } : b)) }
        : m,
    ),
  }))
}

/**
 * Keep the conversation in sync with the kitchen (cross-tab). Started only by the
 * customer screen: the kitchen and presenter views load this module too and share
 * the tab's sessionStorage, so they must never write to the conversation.
 */
export function startOrderSync(): () => void {
  const { orders, staffCalls } = useOrders.getState()
  useChat.getState().syncOrders(orders, staffCalls)
  return useOrders.subscribe((s) => useChat.getState().syncOrders(s.orders, s.staffCalls))
}

// A dev-server hot update re-runs this file and would leave two copies of this saved store, each writing
// over the other's save (the demo page lost chat messages this way). Reload the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())

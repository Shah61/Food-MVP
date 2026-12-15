import { PRODUCT_MAP } from '@/data/menu'
import { uid } from '@/lib/id'
import { lineTitle } from '@/lib/pricing'
import { detectLanguage } from '../mock/language'
import { menuChips } from '../copy'
import type { AgentContext, AgentInput, AgentReply, ChatMessage, ChoiceOption, OrderingAgent, TokenUsage, ToolCall } from '../types'

/** Error from /api/agent, with the server's code (e.g. "out_of_credits", "session_limit"). */
export class AgentHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

interface ServerReply {
  text: string
  toolCalls: { name: string; args: unknown }[]
  usage: TokenUsage
}

/** What the model saw last turn, in words, so "add the second one" still makes sense. */
function describeBlocks(m: ChatMessage): string {
  const notes: string[] = []
  for (const b of m.blocks) {
    if (b.type === 'products') notes.push(`showed cards: ${b.productIds.join(', ')}`)
    if (b.type === 'menu') notes.push(`showed the full menu${b.category ? ` (opened at ${b.category})` : ''}`)
    if (b.type === 'choices' && b.options[0]?.id.startsWith('w_')) notes.push(`asked which item they mean: ${b.options.map((o) => o.label).join(' / ')}${b.selected ? ' (answered)' : ''}; nothing changed`)
    else if (b.type === 'choices') notes.push(`offered buttons: ${b.title ? `[${b.title}${b.selected ? '' : ', not in the order until answered'}] ` : ''}${b.options.map((o) => o.label).join(' / ')}${b.selected ? ' (answered)' : ''}`)
    if (b.type === 'review') notes.push(b.submittedOrderId ? 'order review (sent)' : 'showed order review')
    if (b.type === 'changes') notes.push(`order now: ${b.changes.map((c) => `${c.kind} ${c.qty}× ${lineTitle(c.line)} (${c.line.id})`).join('; ')}`)
    // Product ids and options, so a later "ok, add them" adds exactly what the card showed.
    if (b.type === 'combos') for (const c of b.combos) notes.push(`suggested plan: ${c.items.map((i) => `${i.quantity ?? 1}× ${i.productId} (${(['mode', 'size', 'drinkId', 'sideId', 'flavour'] as const).flatMap((k) => (i[k] ? [`${k}=${i[k]}`] : [])).join(' ')})`).join('; ')} = RM${c.total.toFixed(2)}, not added`)
    if (b.type === 'tracker') notes.push('showed order status')
    if (b.type === 'deal') notes.push(`deal ${b.dealId} save RM${b.saving.toFixed(2)}: ${b.state === 'offer' ? 'offered, no answer yet' : b.state}`)
  }
  return notes.length ? ` [${notes.join(' | ')}]` : ''
}

const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {})

/** Turns raw model tool calls into the app's ToolCall union, dropping anything that points at unknown menu items. */
function normalise(name: string, rawArgs: unknown): ToolCall | null {
  const args = obj(rawArgs)
  switch (name) {
    case 'add_to_order':
    case 'ask_item': {
      if (typeof args.productId !== 'string' || !PRODUCT_MAP[args.productId]) return null
      const quantity = Math.min(20, Math.max(1, Math.round(Number(args.quantity) || 1)))
      return { name, args: { ...(args as object), productId: args.productId, quantity } }
    }
    case 'show_products': {
      const ids = (Array.isArray(args.productIds) ? args.productIds : []).filter((id): id is string => typeof id === 'string' && !!PRODUCT_MAP[id])
      if (!ids.length) return null
      const layout = ['carousel', 'grid', 'hero'].includes(args.layout as string) ? (args.layout as 'carousel' | 'grid' | 'hero') : undefined
      // Suggestions stay short; a request for the whole menu uses show_menu instead.
      return { name, args: { productIds: [...new Set(ids)].slice(0, 12), layout, title: typeof args.title === 'string' ? args.title : undefined } }
    }
    case 'show_menu':
      return { name, args: { category: typeof args.category === 'string' && args.category ? args.category : undefined } }
    case 'show_choices': {
      const options: ChoiceOption[] = (Array.isArray(args.options) ? args.options : [])
        .map(obj)
        .filter((o) => typeof o.label === 'string' && o.label)
        .slice(0, 4)
        .map((o) => ({
          id: uid('c_'),
          label: String(o.label),
          tone: ['primary', 'neutral', 'danger'].includes(o.tone as string) ? (o.tone as ChoiceOption['tone']) : undefined,
          say: typeof o.say === 'string' && o.say ? o.say : String(o.label),
          decline: o.decline === true,
        }))
      return options.length ? { name, args: { options } } : null
    }
    case 'update_order_item':
      return typeof args.lineId === 'string' && typeof args.patch === 'object'
        ? { name, args: { lineId: args.lineId, units: typeof args.units === 'number' ? args.units : undefined, patch: obj(args.patch) } }
        : null
    case 'remove_from_order':
      return typeof args.lineId === 'string' ? { name, args: { lineId: args.lineId, quantity: typeof args.quantity === 'number' ? args.quantity : undefined } } : null
    case 'edit_submitted_order':
    case 'cancel_submitted_order':
      return typeof args.orderId === 'string' ? { name, args: { orderId: args.orderId } } : null
    case 'show_order_status':
      return { name, args: { orderId: typeof args.orderId === 'string' ? args.orderId : undefined } }
    case 'call_staff':
      return { name, args: { reason: typeof args.reason === 'string' ? args.reason : undefined } }
    case 'clear_order':
    case 'show_order_review':
    case 'submit_order':
      return { name, args: {} }
    case 'offer_deal':
    case 'accept_deal':
      return typeof args.dealId === 'string' && args.dealId ? { name, args: { dealId: args.dealId.slice(0, 60) } } : null
    case 'ask_which': {
      const options: ChoiceOption[] = (Array.isArray(args.options) ? args.options : [])
        .map(obj)
        .filter((o) => typeof o.label === 'string' && o.label)
        .slice(0, 4)
        .map((o, i) => ({ id: `${uid('w_')}:${i}`, label: String(o.label), say: String(o.label) }))
      return options.length > 1 ? { name, args: { options } } : null
    }
    case 'undo_last_change':
      return { name, args: {} }
    case 'show_combos': {
      const combos = (Array.isArray(args.combos) ? args.combos : []).map(obj).flatMap((c) => {
        const items = (Array.isArray(c.items) ? c.items : [])
          .map(obj)
          .filter((i) => typeof i.productId === 'string' && !!PRODUCT_MAP[i.productId])
          .map((i) => ({ ...(i as object), productId: String(i.productId), quantity: Math.min(20, Math.max(1, Math.round(Number(i.quantity) || 1))) }))
        return items.length && typeof c.total === 'number' ? [{ id: uid('k_'), title: String(c.title ?? ''), items, total: c.total }] : []
      })
      return combos.length ? { name, args: { combos, title: typeof args.title === 'string' ? args.title : undefined } } : null
    }
    case 'redirect_to_menu':
      return null // becomes the offTopic flag and menu chips, see respond()
    default:
      console.warn('Unknown tool from model:', name)
      return null
  }
}

/** Real LLM waiter: DeepSeek V4.1 Flash (or any OpenRouter model) behind our own /api/agent endpoint. */
export class OpenRouterAgent implements OrderingAgent {
  readonly name = 'openrouter'

  constructor(private endpoint = '/api/agent') {}

  async respond(input: AgentInput, ctx: AgentContext): Promise<AgentReply> {
    // The orchestrator has already appended this message to the history.
    const last = ctx.history[ctx.history.length - 1]
    const past = last?.role === 'user' && last.text === input.text ? ctx.history.slice(0, -1) : ctx.history
    const history = past
      .filter((m) => m.role !== 'event')
      .map((m) => ({ role: m.role, text: m.role === 'assistant' ? (m.text + describeBlocks(m)).trim() : m.text }))
      .filter((m) => m.text)

    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: input.text,
        sessionId: ctx.sessionId,
        history,
        context: {
          lang: ctx.lang,
          table: ctx.table,
          cart: { lines: ctx.cart.lines, editingOrderId: ctx.cart.editingOrderId, deals: ctx.cart.deals, declinedDeals: ctx.cart.declinedDeals, openOffers: ctx.cart.openOffers },
          orders: ctx.orders.slice(0, 5).map((o) => ({ id: o.id, number: o.number, status: o.status, lines: o.lines, payment: o.payment })),
          awaitingPayment: ctx.awaitingPayment,
          undo: ctx.undo,
        },
      }),
    })
    const data = (await res.json().catch(() => ({}))) as Partial<ServerReply> & { error?: string; message?: string }
    if (!res.ok) throw new AgentHttpError(res.status, data.error ?? 'error', data.message ?? `Agent endpoint ${res.status}`)

    const toolCalls = (data.toolCalls ?? []).map((t) => normalise(t.name, t.args)).filter((c): c is ToolCall => c !== null)
    // The chat shows plain text: drop markdown emphasis the model sometimes adds.
    const text = (data.text ?? '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/(^|\s)\*([^*\s][^*]*)\*/g, '$1$2')
    const lang = detectLanguage(input.text, ctx.lang).lang
    // Not about food: the server already kept the words short; the chips are the way back to the menu.
    const offTopic = (data.toolCalls ?? []).some((t) => t.name === 'redirect_to_menu')
    return { lang, text, toolCalls, usage: data.usage, offTopic, suggestions: offTopic ? menuChips(lang) : undefined }
  }
}

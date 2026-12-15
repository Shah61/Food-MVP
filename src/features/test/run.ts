import type { ChatMessage, UIBlock } from '@/ai/types'
import { restartTable } from '@/features/demo/bridge'
import { sleep } from '@/lib/id'
import { apiUrl } from '@/lib/api'
import { useCart } from '@/store/cart'
import { useChat } from '@/store/chat'
import { ordersForSession, useOrders } from '@/store/orders'
import { CASES, type Snapshot, type Step, type TestCase } from './cases'
import { MESSY_CASES } from './messyCases'
import { PLAN_CASES } from './planCases'
import { AMBIG_CASES } from './ambigCases'

export interface CaseResult {
  id: string
  lang: TestCase['lang']
  title: string
  pass: boolean
  failures: string[]
  input: number
  output: number
  cost: number
  calls: number
  ms: number
  /** Per AI reply: server time and the extra checks it ran (for the latency and cost report). */
  turns: { ms: number; cost: number; checks: number; checkMs: number; checkCost: number; rewrites: number; rewriteMs: number; rewriteCost: number }[]
  transcript: string[]
}

export interface RunState {
  running: boolean
  /** Why the run refused to start (not a local test database). */
  error?: string
  current?: string
  results: CaseResult[]
  total: number
}

declare global {
  interface Window {
    __testResults?: RunState
  }
}

let token = 0
export const stopTests = () => void token++

const busy = () => {
  const s = useChat.getState()
  return s.thinking || s.submitting || s.paying
}

async function waitIdle(alive: () => boolean, maxMs = 60_000) {
  const end = Date.now() + maxMs
  await sleep(120)
  while (alive() && busy() && Date.now() < end) await sleep(150)
  await sleep(250)
}

async function waitFor<T>(find: () => T | null, maxMs = 3000): Promise<T | null> {
  const end = Date.now() + maxMs
  for (;;) {
    const v = find()
    if (v || Date.now() > end) return v
    await sleep(100)
  }
}

const q = <E extends HTMLElement>(sel: string) => document.querySelector<E>(sel)

/** One step through the real screen: type and press send, or tap the real buttons. */
async function perform(step: Step, alive: () => boolean): Promise<string | null> {
  if ('say' in step) {
    useChat.getState().setDraft(step.say)
    const btn = await waitFor(() => q<HTMLButtonElement>('[data-send]:not(:disabled)'))
    if (!btn) return `send button missing for "${step.say}"`
    btn.click()
    await waitIdle(alive)
    return null
  }
  if ('tap' in step) {
    const btn = await waitFor(() => q<HTMLButtonElement>(`[data-confirm="${step.tap}"]`))
    // "Confirm my order" in words may open the payment card straight away: nothing left to say yes to.
    if (!btn && step.tap === 'yes' && q('[data-pay-method]')) return null
    if (!btn) return `no ${step.tap.toUpperCase()} button`
    btn.click()
    await sleep(400)
    return null
  }
  if ('pick' in step) {
    // Answer a button question only if one is showing: the AI may not need to ask.
    await sleep(200)
    const btn = [...document.querySelectorAll<HTMLButtonElement>(`[data-choice$=":${step.pick}"]`)].find((b) => !b.disabled)
    if (!btn) return null
    btn.click()
    await waitIdle(alive)
    return null
  }
  if ('deal' in step) {
    const btn = await waitFor(() => q<HTMLButtonElement>(`[data-deal-answer="${step.deal}"]`))
    if (!btn) return `no deal ${step.deal.toUpperCase()} button`
    btn.click()
    await sleep(400)
    return null
  }
  const method = await waitFor(() => q<HTMLButtonElement>(`[data-pay-method="${step.pay}"]`))
  if (!method) return 'no payment card'
  method.click()
  await sleep(150)
  q<HTMLButtonElement>('[data-pay]')?.click()
  await waitIdle(alive)
  return null
}

function snapshot(from: number): Snapshot {
  const { messages, sessionId } = useChat.getState()
  const mine = messages.slice(from)
  const replies = mine.filter((m) => m.role === 'assistant')
  const blocks = mine.flatMap((m) => m.blocks)
  const orders = ordersForSession(useOrders.getState().orders, sessionId)
  const review = [...blocks].reverse().find((b): b is Extract<UIBlock, { type: 'review' }> => b.type === 'review')
  const stage: Snapshot['stage'] = !review
    ? undefined
    : review.submittedOrderId
      ? orders.find((o) => o.id === review.submittedOrderId)?.payment
        ? 'paid'
        : undefined
      : (review.stage ?? 'confirm')
  return {
    cart: useCart.getState().lines,
    orders,
    replies,
    lastReply: [...replies].reverse().find((m) => m.text.trim())?.text ?? '',
    stage,
    productsShown: blocks.flatMap((b) => (b.type === 'products' ? b.productIds : [])),
    menuShown: blocks.some((b) => b.type === 'menu'),
    staffCalled: blocks.some((b) => b.type === 'staff'),
    errors: blocks.filter((b) => b.type === 'error').length,
    dealOffers: blocks.flatMap((b) => (b.type === 'deal' ? [{ dealId: b.dealId, state: b.state }] : [])),
    askedFinish: blocks.some((b) => b.type === 'choices' && b.options[0]?.id.startsWith('f_')),
    itemQuestions: blocks.filter((b) => b.type === 'choices' && b.options[0]?.id.startsWith('q_')).length,
    plans: blocks.flatMap((b) => (b.type === 'combos' ? b.combos.map((c) => ({ total: c.total, items: c.items })) : [])),
    pending: (() => {
      const last = [...replies].reverse().find((m) => m.blocks.length)
      return (last?.blocks ?? []).flatMap((b) => (b.type === 'choices' && !b.selected && b.options[0]?.id.startsWith('q_') ? [b.title ?? ''] : []))
    })(),
    dealsApplied: [...useCart.getState().deals.map((d) => d.dealId), ...orders.flatMap((o) => (o.deals ?? []).map((d) => d.dealId))],
  }
}

export function describeLine(l: import('@/data/types').LineItem): string {
  const bits = [l.mode, l.size, l.drinkId && `drink ${l.drinkId}`, l.sideId && `side ${l.sideId}`, l.flavour, ...l.modifiers, l.note && `note "${l.note}"`].filter(Boolean)
  return `${l.qty}× ${l.productId} (${bits.join(', ')})`
}

function line(m: ChatMessage): string {
  const blocks = m.blocks.map((b) =>
    b.type === 'choices' ? `ask:${b.options.map((o) => o.id.split(':')[1]).join('/')}${b.selected ? `=${b.selected.split(':')[1]}` : ''}` : b.type === 'review' ? `review:${b.submittedOrderId ? 'paid' : (b.stage ?? 'confirm')}` : b.type === 'deal' ? `deal:${b.dealId}:${b.state}` : b.type,
  )
  return `${m.role === 'user' ? 'GUEST' : 'AI'}: ${m.text}${blocks.length ? ` [${blocks.join(', ')}]` : ''}`
}

async function runCase(c: TestCase, alive: () => boolean): Promise<CaseResult> {
  restartTable()
  await sleep(500)
  const from = useChat.getState().messages.length
  const started = Date.now()
  const failures: string[] = []
  /** The order after each step, to read alongside the conversation. */
  const marks = new Map<number, string>()
  for (const [n, step] of c.steps.entries()) {
    if (!alive()) break
    const before = useCart.getState().lines
    const at = useChat.getState().messages.length
    const err = await perform(step, alive)
    if (err) failures.push(err)
    // Per-step checks: the order right before and after this message, and the reply to it.
    if ('say' in step && step.expect?.length) {
      const reply = [...useChat.getState().messages.slice(at)].reverse().find((m) => m.role === 'assistant')
      for (const check of step.expect) {
        const f = check(before, useCart.getState().lines, reply)
        if (f) failures.push(`step ${n + 1} "${step.say}": ${f}`)
      }
    }
    marks.set(useChat.getState().messages.length, useCart.getState().lines.map(describeLine).join('; ') || 'empty')
  }
  const snap = snapshot(from)
  for (const check of c.checks) {
    const f = check(snap)
    if (f) failures.push(f)
  }
  const usage = snap.replies.map((m) => m.usage).filter((u) => !!u)
  return {
    id: c.id,
    lang: c.lang,
    title: c.title,
    pass: failures.length === 0,
    failures,
    input: usage.reduce((n, u) => n + u.input, 0),
    output: usage.reduce((n, u) => n + u.output, 0),
    cost: usage.reduce((n, u) => n + (u.cost ?? 0), 0),
    calls: usage.reduce((n, u) => n + (u.steps ?? 1), 0),
    ms: Date.now() - started,
    turns: usage.map((u) => ({
      ms: u.ms ?? 0,
      cost: u.cost ?? 0,
      checks: u.checks?.calls ?? 0,
      checkMs: u.checks?.ms ?? 0,
      checkCost: u.checks?.cost ?? 0,
      rewrites: u.rewrites?.calls ?? 0,
      rewriteMs: u.rewrites?.ms ?? 0,
      rewriteCost: u.rewrites?.cost ?? 0,
    })),
    transcript: [
      ...useChat.getState().messages.slice(from).flatMap((m, i) => {
        const cart = marks.get(from + i + 1)
        return cart === undefined ? [line(m)] : [line(m), `   (order now: ${cart})`]
      }),
      `ORDER (cart): ${snap.cart.map(describeLine).join('; ') || 'empty'}`,
      ...snap.orders.map((o) => `SENT #${o.number} ${o.payment ? `paid RM${o.payment.amount.toFixed(2)}` : 'unpaid'} total RM${o.total.toFixed(2)}: ${o.lines.map(describeLine).join('; ')}`),
    ],
  }
}

/** Run cases one after another on this screen. `ids` empty = all 30. */
export async function runTests(ids: string[], onUpdate: (s: RunState) => void) {
  const mine = ++token
  const alive = () => mine === token
  const pool = [...CASES, ...MESSY_CASES, ...PLAN_CASES, ...AMBIG_CASES]
  const list = ids.includes('messy') ? MESSY_CASES : ids.includes('plan') ? PLAN_CASES : ids.includes('ambig') ? AMBIG_CASES : ids.length ? ids.flatMap((id) => pool.filter((c) => c.id === id)) : CASES
  const state: RunState = { running: true, results: [], total: list.length }
  const emit = () => {
    window.__testResults = { ...state, results: [...state.results] }
    onUpdate(window.__testResults)
  }
  // These conversations place real orders: only ever on a backend that reports a local test database.
  const health = (await fetch(apiUrl('/api/health'))
    .then((r) => r.json())
    .catch(() => null)) as { testDb?: unknown } | null
  if (health?.testDb !== true) {
    state.running = false
    state.error = 'Refusing to run: the backend this app talks to is not on a local test database (DATABASE_URL must be on this computer and named like food_e2e). Tests never run against the live database.'
    emit()
    return
  }
  emit()
  for (const c of list) {
    if (!alive()) break
    state.current = c.id
    emit()
    const result = await runCase(c, alive)
    if (!alive()) return // a newer run took over (or Stop was pressed): it reports instead
    state.results.push(result)
    emit()
  }
  if (!alive()) return
  state.running = false
  state.current = undefined
  emit()
  console.table(state.results.map(({ id, pass, failures, input, output, cost, calls, ms }) => ({ id, pass, failures: failures.join('; '), input, output, cost, calls, ms })))
}

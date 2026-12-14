import type { ChatMessage, UIBlock } from '@/ai/types'
import { restartTable } from '@/features/demo/bridge'
import { sleep } from '@/lib/id'
import { useCart } from '@/store/cart'
import { useChat } from '@/store/chat'
import { ordersForSession, useOrders } from '@/store/orders'
import { CASES, type Snapshot, type Step, type TestCase } from './cases'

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
  transcript: string[]
}

export interface RunState {
  running: boolean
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
    dealsApplied: [...useCart.getState().deals.map((d) => d.dealId), ...orders.flatMap((o) => (o.deals ?? []).map((d) => d.dealId))],
  }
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
  for (const step of c.steps) {
    if (!alive()) break
    const err = await perform(step, alive)
    if (err) failures.push(err)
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
    transcript: useChat.getState().messages.slice(from).map(line),
  }
}

/** Run cases one after another on this screen. `ids` empty = all 30. */
export async function runTests(ids: string[], onUpdate: (s: RunState) => void) {
  const mine = ++token
  const alive = () => mine === token
  const list = ids.length ? CASES.filter((c) => ids.includes(c.id)) : CASES
  const state: RunState = { running: true, results: [], total: list.length }
  const emit = () => {
    window.__testResults = { ...state, results: [...state.results] }
    onUpdate(window.__testResults)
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

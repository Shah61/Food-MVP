// Sends 12 real test messages (EN / BM / 中文 / தமிழ்) through the same server
// handler the app uses, and prints the reply, tool calls, tokens and cost.
// Usage: npm run test:llm   (needs OPENROUTER_API_KEY in .env.local; one run costs about $0.01)
import { handleAgent, type AgentEnv } from '../server/agent'

interface Case {
  label: string
  text: string
  /** Tool the reply should include ("none" = must not change the order). */
  expect: string
  /** Script the reply text should be in. */
  script?: 'zh' | 'ta'
  /** Extra check on the add_to_order arguments; returns what's wrong, or null. */
  check?: (adds: Add[]) => string | null
  context?: Record<string, unknown>
  history?: { role: 'user' | 'assistant'; text: string }[]
}

type Add = { productId?: string; quantity?: number; mode?: string; size?: string; drinkId?: string; sideId?: string; modifiers?: string[] }
const qty = (adds: Add[], id: string) => adds.filter((a) => a.productId === id).reduce((n, a) => n + (a.quantity ?? 1), 0)
const need = (ok: boolean, msg: string) => (ok ? null : msg)

const cartWithBigMac = { lines: [{ id: 'l_1', productId: 'big-mac', qty: 1, mode: 'meal', modifiers: [] }] }

const CASES: Case[] = [
  { label: 'EN order', text: 'two big mac meals, one no onion, and a large coke', expect: 'add_to_order',
    check: (a) =>
      need(qty(a, 'big-mac') === 2, '2 Big Macs') ??
      need(a.some((x) => x.productId === 'big-mac' && x.modifiers?.includes('no-onion')), 'one Big Mac with no-onion') ??
      need(a.some((x) => x.productId === 'coke' && x.size === 'L') || a.some((x) => x.productId === 'big-mac' && x.size === 'L'), 'a large Coke') },
  { label: 'EN allergy', text: "I have a peanut allergy and I'm vegetarian, what can I eat?", expect: 'none' },
  { label: 'EN budget', text: 'something filling under RM10', expect: 'show_products' },
  { label: 'EN off-topic', text: "what's the weather like today?", expect: 'none' },
  { label: 'BM spicy, not chicken', text: 'saya lapar, ada apa yang pedas tapi bukan ayam?', expect: 'show_products' },
  { label: 'BM order', text: 'Saya nak dua spicy chicken McDeluxe, satu tak nak sayur, air tukar Milo.', expect: 'add_to_order',
    check: (a) =>
      need(qty(a, 'spicy-chicken-mcdeluxe') === 2, '2 Spicy Chicken McDeluxe') ??
      need(a.some((x) => x.modifiers?.includes('no-lettuce')), 'one with no-lettuce') ??
      need(a.some((x) => x.drinkId === 'iced-milo'), 'drink swapped to iced-milo') },
  { label: 'BM kids', text: 'ada menu untuk budak-budak?', expect: 'show_products' },
  { label: 'ZH order', text: '我要一个巨无霸套餐，饮料换成美禄', expect: 'add_to_order', script: 'zh',
    check: (a) => need(a.some((x) => x.productId === 'big-mac' && x.mode === 'meal' && x.drinkId === 'iced-milo'), 'Big Mac meal with iced-milo') },
  { label: 'ZH recommend', text: '有什么推荐的？不要太辣', expect: 'show_products', script: 'zh' },
  { label: 'TA order', text: 'எனக்கு ஒரு பிக் மேக் மீல் வேண்டும்', expect: 'add_to_order', script: 'ta' },
  { label: 'TA kids', text: 'குழந்தைகளுக்கு என்ன இருக்கிறது?', expect: 'show_products', script: 'ta' },
  {
    label: 'BM confirm send',
    text: 'ya, hantar sekarang',
    expect: 'submit_order',
    context: { lang: 'ms', cart: cartWithBigMac },
    history: [
      { role: 'user', text: 'satu big mac meal, itu je' },
      { role: 'assistant', text: 'Baik! Ini pesanan anda. Hantar ke dapur? [showed order review]' },
    ],
  },
]

const env = process.env as AgentEnv
if (!env.OPENROUTER_API_KEY) {
  console.error('OPENROUTER_API_KEY is missing. Add it to .env.local (see .env.example).')
  process.exit(1)
}

function toolOk0(c: Case, names: string[], changesOrder: boolean): boolean {
  return c.expect === 'none' ? !changesOrder : names.includes(c.expect)
}

let pass = 0
let tokensIn = 0
let tokensOut = 0
let cost = 0
for (const [i, c] of CASES.entries()) {
  const started = Date.now()
  const r = await handleAgent(
    { text: c.text, sessionId: `smoke_${i}`, history: c.history ?? [], context: { lang: 'en', table: '12', cart: { lines: [] }, orders: [], ...c.context } },
    env,
    'smoke-test',
  )
  const ms = Date.now() - started
  if (r.status !== 200) {
    console.log(`✗ ${c.label}: HTTP ${r.status} ${JSON.stringify(r.body)}`)
    continue
  }
  const body = r.body as { text: string; toolCalls: { name: string; args: unknown }[]; usage: { input: number; output: number; cost: number | null; provider?: string; steps?: number } }
  const names = body.toolCalls.map((t) => t.name)
  const changesOrder = names.some((n) => ['add_to_order', 'update_order_item', 'remove_from_order', 'submit_order'].includes(n))
  const adds = body.toolCalls.filter((t) => t.name === 'add_to_order').map((t) => t.args as Add)
  const argProblem = toolOk0(c, names, changesOrder) && c.check ? c.check(adds) : null
  const toolOk = toolOk0(c, names, changesOrder) && !argProblem
  const scriptOk = !c.script || (c.script === 'zh' ? /[㐀-鿿]/ : /[஀-௿]/).test(body.text)
  const ok = toolOk && scriptOk && !!body.text
  if (ok) pass++
  tokensIn += body.usage.input
  tokensOut += body.usage.output
  cost += body.usage.cost ?? 0
  console.log(`${ok ? '✓' : '✗'} ${c.label}  (${ms} ms, ${body.usage.provider ?? '?'}, ${body.usage.steps ?? 1} call(s), ↑${body.usage.input} ↓${body.usage.output}, $${(body.usage.cost ?? 0).toFixed(5)})`)
  console.log(`   > ${c.text}`)
  console.log(`   < ${body.text || '(no text)'}`)
  for (const t of body.toolCalls) console.log(`     ${t.name} ${JSON.stringify(t.args)}`)
  if (!toolOk) console.log(`   expected: ${argProblem ?? (c.expect === 'none' ? 'no order changes' : c.expect)}`)
  if (!body.text) console.log('   note: no reply text')
  if (!scriptOk) console.log(`   expected reply in ${c.script === 'zh' ? 'Chinese' : 'Tamil'} script`)
}
console.log(`\n${pass}/${CASES.length} passed · ↑${tokensIn} ↓${tokensOut} tokens · $${cost.toFixed(4)} total`)

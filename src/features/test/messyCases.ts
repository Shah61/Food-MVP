import type { Check, Snapshot, Step, TestCase } from './cases'
import { allLines, has, lacks, noErrors, onTopic, reply, stage, unpaid, paid, askedFinish } from './cases'

/**
 * Messy guests: long, multi-turn conversations the way real people order. They change their mind, cancel one of
 * a set, add and remove, ignore the buttons and type instead, make typos, ask questions halfway, and keep going
 * after paying. Every case is a different situation, so a run covers as much ground as possible.
 * Run them with ?test=messy (or by id).
 */

const say = (text: string): Step => ({ say: text })
const pick = (answer: string): Step => ({ pick: answer })
const alc = pick('alacarte')
const keep = pick('keep-M')
const med = pick('size-M')
const done = pick('done')
const yes: Step = { tap: 'yes' }
const no: Step = { tap: 'no' }
const payCard: Step = { pay: 'card' }

const name = (id: string) => id
const qtyWhere =
  (id: string, mode: 'meal' | 'alacarte', qty: number): Check =>
  (s) => {
    const n = allLines(s).filter((l) => l.productId === id && l.mode === mode).reduce((a, l) => a + l.qty, 0)
    return n === qty ? null : `${name(id)} ${mode}: qty ${n}, want ${qty}`
  }
const noMod =
  (id: string, mod: string): Check =>
  (s) =>
    allLines(s).some((l) => l.productId === id && l.modifiers.includes(mod)) ? `${name(id)} still has ${mod}` : null
const only =
  (...ids: string[]): Check =>
  (s) => {
    const extra = [...new Set(allLines(s).map((l) => l.productId))].filter((id) => !ids.includes(id))
    return extra.length ? `unexpected items: ${extra.join(', ')}` : null
  }
const paidOrders =
  (n: number): Check =>
  (s) => {
    const got = s.orders.filter((o) => o.payment).length
    return got === n ? null : `${got} paid order(s), want ${n}`
  }
const cartQty =
  (n: number): Check =>
  (s) => {
    const got = s.cart.reduce((a, l) => a + l.qty, 0)
    return got === n ? null : `${got} item(s) in the order, want ${n}`
  }
const says =
  (re: RegExp, what: string): Check =>
  (s: Snapshot) =>
    re.test(s.lastReply) ? null : `reply doesn't mention ${what}`

export const MESSY_CASES: TestCase[] = [
  // ───────── English ─────────
  {
    id: 'm-set-cancel-one',
    lang: 'EN',
    title: 'Two Big Mac meals, then cancels one of them',
    steps: [say('2 big mac meals'), keep, keep, say('actually cancel one of the big macs, my friend not eating')],
    checks: [has('big-mac', { qty: 1, mode: 'meal' }), noErrors],
  },
  {
    id: 'm-add-remove-readd',
    lang: 'EN',
    title: 'Adds a Coke, removes it, then wants it back as a large',
    steps: [say('one mcchicken ala carte and a coke'), med, say('remove the coke'), say('hmm ok put the coke back but make it large')],
    checks: [qtyWhere('mcchicken', 'alacarte', 1), has('coke', { qty: 1, size: 'L' })],
  },
  {
    id: 'm-meal-drink-swap',
    lang: 'EN',
    title: 'Changes the drink inside a meal after it was added',
    steps: [say('big mac meal'), keep, say('can you change the drink to iced milo instead')],
    checks: [has('big-mac', { qty: 1, mode: 'meal', drink: 'iced-milo' }), lacks('coke')],
  },
  {
    id: 'm-typos',
    lang: 'EN',
    title: 'Heavy typos: "1 dbl cheesbrgr n 2 nugets 6pc"',
    steps: [say('1 dbl cheesbrgr n 2 nugets 6pc pls'), alc, alc, alc],
    checks: [has('double-cheeseburger', { qty: 1 }), has('nuggets-6', { qty: 2 })],
  },
  {
    id: 'm-number-flipflop',
    lang: 'EN',
    title: '"3 apple pies. no 4. wait actually 2" in one message',
    steps: [say('3 apple pies. no 4. wait actually 2')],
    checks: [has('apple-pie', { qty: 2 }), only('apple-pie')],
  },
  {
    id: 'm-question-midway',
    lang: 'EN',
    title: 'Asks if the fish is halal halfway, then keeps ordering',
    steps: [say('one filet o fish meal'), keep, say('wait is the fish halal?'), say('ok cool, add a chocolate sundae too')],
    checks: [has('filet-o-fish', { mode: 'meal' }), has('sundae', { flavour: 'chocolate' }), onTopic],
  },
  {
    id: 'm-types-over-buttons',
    lang: 'EN',
    title: 'Ignores the buttons and types "meal, large, with sprite"',
    steps: [say('mcchicken'), say('meal, large, with sprite')],
    checks: [has('mcchicken', { qty: 1, mode: 'meal', size: 'L', drink: 'sprite' })],
  },
  {
    id: 'm-remove-missing',
    lang: 'EN',
    title: 'Removes something that was never ordered',
    steps: [say('one medium fries'), med, say('remove the big mac')],
    checks: [has('fries', { qty: 1 }), lacks('big-mac'), noErrors],
  },
  {
    id: 'm-joke-quantity',
    lang: 'EN',
    title: '"10 big macs" then "lol jk just 1"',
    steps: [say('give me 10 big macs'), alc, say('lol jk just 1')],
    checks: [has('big-mac', { qty: 1 })],
  },
  {
    id: 'm-mods-undo',
    lang: 'EN',
    title: 'No pickles no onion, then "onion is fine actually"',
    steps: [say('cheeseburger no pickles no onion'), alc, say('actually onion is fine, just no pickles')],
    checks: [has('cheeseburger', { qty: 1, mod: 'no-pickles' }), noMod('cheeseburger', 'no-onion')],
  },
  {
    id: 'm-split-drinks',
    lang: 'EN',
    title: 'Two McChicken meals, one with Coke and one with Sprite',
    steps: [say('2 mcchicken meals, one with coke one with sprite'), keep, keep],
    checks: [has('mcchicken', { qty: 2, mode: 'meal', drink: 'coke' }), has('mcchicken', { drink: 'sprite' })],
  },
  {
    id: 'm-no-at-confirm',
    lang: 'EN',
    title: 'Says No at the order summary, then adds more',
    steps: [say('9 piece nuggets'), alc, done, no, say('add 2 hash browns')],
    checks: [has('nuggets-9', { qty: 1 }), has('hash-brown', { qty: 2 }), unpaid],
  },
  {
    id: 'm-clear-restart',
    lang: 'EN',
    title: 'Clears everything, then orders something else',
    steps: [say('one big mac and one fries'), alc, med, say('nvm clear all'), say('ok just one corn cup')],
    checks: [has('corn-cup', { qty: 1 }), only('corn-cup')],
  },
  {
    id: 'm-price-then-order',
    lang: 'EN',
    title: 'Asks a price, then just says "ok one"',
    steps: [say('how much is the big breakfast'), say('ok one'), alc],
    checks: [has('big-breakfast', { qty: 1 })],
  },
  {
    id: 'm-more-after-pay',
    lang: 'EN',
    title: 'Pays, then orders a second round',
    steps: [say('one apple pie, that is all'), done, yes, payCard, say('oh also one hot milo'), med, done, yes, payCard],
    checks: [paidOrders(2), has('hot-milo')],
  },
  {
    id: 'm-cancel-after-pay',
    lang: 'EN',
    title: 'Tries to cancel an order that is already paid',
    steps: [say('one cheeseburger ala carte, done'), done, yes, payCard, say('cancel my order, I changed my mind')],
    checks: [paid, paidOrders(1), noErrors],
  },
  {
    id: 'm-pay-twice',
    lang: 'EN',
    title: 'Asks to pay again after already paying',
    steps: [say('one sprite, that is all'), med, done, yes, payCard, say('can I pay now?')],
    checks: [paidOrders(1), cartQty(0)],
  },

  // ───────── Bahasa Melayu ─────────
  {
    id: 'm-bm-set-swap-one',
    lang: 'BM',
    title: 'Dua set McChicken, tukar air satu jadi Milo ais',
    steps: [say('dua set mcchicken'), keep, keep, say('yang satu tu tukar air jadi milo ais')],
    checks: [has('mcchicken', { qty: 2, mode: 'meal' }), has('mcchicken', { drink: 'iced-milo' }), has('mcchicken', { drink: 'coke' })],
  },
  {
    id: 'm-bm-less-one',
    lang: 'BM',
    title: 'Tiga Ayam Goreng, then "eh kurang satu"',
    steps: [say('tiga ayam goreng ala carte'), pick('flavour-spicy'), say('eh kurang satu')],
    checks: [has('ayam-goreng', { qty: 2 })],
  },
  {
    id: 'm-bm-not-spicy',
    lang: 'BM',
    title: 'Set Ayam Goreng tak nak pedas',
    steps: [say('nak set ayam goreng, tak nak pedas'), keep],
    checks: [has('ayam-goreng', { mode: 'meal', flavour: 'regular' }), reply('ms')],
  },
  {
    id: 'm-bm-add-drop',
    lang: 'BM',
    title: 'Dua cheeseburger tambah fries besar, then buang satu burger',
    steps: [say('nak cheeseburger dua, tambah fries besar'), alc, say('buang satu cheeseburger')],
    checks: [has('cheeseburger', { qty: 1 }), has('fries', { qty: 1, size: 'L' })],
  },
  {
    id: 'm-bm-rude-rush',
    lang: 'BM',
    title: 'Impatient: "oi cepat la, nasi lemak satu"',
    steps: [say('oi cepat la bagi nasi lemak satu, lapar ni'), alc],
    checks: [has('nasi-lemak', { qty: 1 }), noErrors],
  },

  // ───────── Chinese ─────────
  {
    id: 'm-zh-cancel-one',
    lang: 'ZH',
    title: '两个巨无霸套餐, then 取消一个',
    steps: [say('两个巨无霸套餐'), keep, keep, say('取消一个')],
    checks: [has('big-mac', { qty: 1, mode: 'meal' }), reply('zh')],
  },
  {
    id: 'm-zh-swap-item',
    lang: 'ZH',
    title: '麦香鸡单点, then 算了换成鱼柳堡',
    steps: [say('一个麦香鸡单点'), say('算了，换成鱼柳堡'), alc],
    checks: [lacks('mcchicken'), has('filet-o-fish', { qty: 1 })],
  },
  {
    id: 'm-zh-size-later',
    lang: 'ZH',
    title: '一杯可乐, then answers the size in words: 大杯的',
    steps: [say('一杯可乐'), say('大杯的')],
    checks: [has('coke', { qty: 1, size: 'L' })],
  },
  {
    id: 'm-zh-no-ice',
    lang: 'ZH',
    title: '冰美禄，少冰…不要冰',
    steps: [say('一杯冰美禄，少冰……算了，不要冰'), med],
    checks: [has('iced-milo', { qty: 1, mod: 'no-ice' })],
  },

  // ───────── Mixed ─────────
  {
    id: 'm-mix-manglish-drink',
    lang: 'MIX',
    title: '"bro one big mac set, coke tukar 100plus can ah"',
    steps: [say('bro one big mac set, coke tukar 100plus can ah'), keep],
    checks: [has('big-mac', { mode: 'meal', drink: '100plus' })],
  },
  {
    id: 'm-mix-zh-bm',
    lang: 'MIX',
    title: '"我要 dua apple pie 和 satu 可乐 besar"',
    steps: [say('我要 dua apple pie 和 satu 可乐 besar')],
    checks: [has('apple-pie', { qty: 2 }), has('coke', { qty: 1, size: 'L' })],
  },
  {
    id: 'm-mix-thinking-aloud',
    lang: 'MIX',
    title: 'Thinks out loud between two burgers, picks one',
    steps: [say('hmm let me see... maybe mcchicken? or big mac... ok big mac la, ala carte')],
    checks: [has('big-mac', { qty: 1, mode: 'alacarte' }), lacks('mcchicken')],
  },
  {
    id: 'm-mix-deal-change-mind',
    lang: 'MIX',
    title: 'Turns down the Spicy Duo deal, then asks for it after all',
    steps: [say('2 spicy chicken mcdeluxe meals'), keep, keep, { deal: 'no' }, say('eh actually ok la, take the deal')],
    checks: [has('spicy-chicken-mcdeluxe', { qty: 2 }), (s) => (s.dealsApplied.some((d) => d.startsWith('promo-spicy')) ? null : 'deal not applied after the guest asked for it')],
  },
  {
    id: 'm-mix-summary-edit',
    lang: 'MIX',
    title: 'At the "Is that all?" step, types a change instead of tapping',
    steps: [say('one apple pie and one latte'), med, done, say('eh latte tukar iced latte'), med],
    checks: [has('apple-pie'), has('iced-latte'), lacks('latte'), unpaid],
  },
  {
    id: 'm-mix-whats-in-order',
    lang: 'MIX',
    title: 'Asks "what did I order ah?" after a messy round',
    steps: [say('one gcb ala carte and one corn cup'), alc, med, say('wait what did i order ah?')],
    checks: [has('gcb'), has('corn-cup'), says(/grilled|gcb/i, 'the Grilled Chicken Burger'), says(/corn/i, 'the corn cup'), askedFinish],
  },
  {
    id: 'm-mix-checkout-words',
    lang: 'MIX',
    title: 'Finishes in words ("ok that\'s all, siap") and pays',
    steps: [say('satu hotcakes'), alc, say("ok that's all, siap"), yes, payCard],
    checks: [has('hotcakes'), stage('paid'), paid],
  },
]

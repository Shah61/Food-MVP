import type { LineItem } from '@/data/types'
import type { Check, Step, StepCheck, TestCase } from './cases'
import { after, asks, changed, describeOrder, noClaim, unchanged } from './stepChecks'

/**
 * Vague references ("that one", "it", "the other one", "undo that", "never mind") in English, Malay and
 * Chinese, on different orders. Every step checks the order before and after it: a question may never
 * come with a change, an unclear message never changes the order, and a clear one is not over-asked.
 */

const say = (text: string, ...expect: StepCheck[]): Step => ({ say: text, expect: [noClaim, ...expect] })
const pick = (choice: string): Step => ({ pick: choice })

const units = (lines: LineItem[]) => lines.reduce((n, l) => n + l.qty, 0)

/** The order is exactly these units: [productId, mode, size?, drink?, modifier?]. */
const is =
  (...want: [string, string, string?, string?, string?][]) =>
  (lines: LineItem[]): string | null => {
    const left = [...lines.flatMap((l) => Array.from({ length: l.qty }, () => l))]
    for (const [id, mode, size, drink, mod] of want) {
      const i = left.findIndex((l) => l.productId === id && l.mode === mode && (!size || (l.size ?? 'M') === size) && (!drink || l.drinkId === drink) && (!mod || l.modifiers.includes(mod)))
      if (i < 0) return `expected ${[id, mode, size, drink, mod].filter(Boolean).join(' ')}; order is ${describeOrder(lines)}`
      left.splice(i, 1)
    }
    return left.length ? `unexpected extra: ${describeOrder(left)}` : null
  }

// Orders the cases start from.
const twoSets = after(is(['big-mac', 'meal', 'M'], ['mcchicken', 'meal', 'M']))
const setAndAlone = after(is(['big-mac', 'meal', 'M'], ['mcchicken', 'alacarte']))
const twoBigMacs = after(is(['big-mac', 'alacarte', undefined, undefined, 'no-onion'], ['big-mac', 'alacarte', undefined, undefined, 'extra-cheese']))
const threeLines = after(is(['big-mac', 'meal', 'M'], ['mcchicken', 'meal', 'M'], ['coke', 'alacarte', 'L']))

const SETS = 'Give me a Big Mac set and a McChicken set.'
const SETS_MS = 'Bagi satu set Big Mac dengan satu set McChicken.'
const SETS_ZH = '一个巨无霸套餐和一个麦香鸡套餐。'

/** Both meals got the drink, or neither did: never just one of them picked for the guest. */
const bothOrNeither =
  (drinks: string[]): StepCheck =>
  (b, a) => {
    if (unchanged(b, a, undefined) === null) return null
    const meals = a.filter((l) => l.mode === 'meal')
    return meals.length === 2 && meals.every((l) => drinks.includes(l.drinkId ?? '')) && units(a) === units(b) ? null : `changed only one meal's drink: ${describeOrder(a)}`
  }

const noErrors: Check = (s) => (s.errors ? `${s.errors} error card(s)` : null)

export const AMBIG_CASES: TestCase[] = [
  // ── Two sets: "that one" / "it" / "the drink" point at nothing in particular ──
  { id: 'a01', lang: 'EN', title: '"Make that one large", then names it', steps: [say(SETS, twoSets), say('make that one large', unchanged, asks), say('the mcchicken', after(is(['big-mac', 'meal', 'M'], ['mcchicken', 'meal', 'L'])))], checks: [noErrors] },
  { id: 'a02', lang: 'EN', title: '"Remove the drink" with two sets', steps: [say(SETS, twoSets), say('remove the drink', unchanged)], checks: [noErrors] },
  { id: 'a03', lang: 'EN', title: '"Change that drink to Sprite", then "big mac one"', steps: [say(SETS, twoSets), say('change that drink to sprite', unchanged, asks), say('big mac one', after(is(['big-mac', 'meal', 'M', 'sprite'], ['mcchicken', 'meal', 'M', 'coke'])))], checks: [noErrors] },
  { id: 'a04', lang: 'BM', title: '"Buang yang tu" with two sets', steps: [say(SETS_MS, twoSets), say('buang yang tu', unchanged, asks)], checks: [noErrors] },
  { id: 'a05', lang: 'BM', title: '"Tukar air jadi milo": both or ask, never one picked', steps: [say(SETS_MS, twoSets), say('tukar air jadi milo', bothOrNeither(['iced-milo', 'hot-milo']))], checks: [noErrors] },
  { id: 'a06', lang: 'ZH', title: '"那个不要了" with two sets', steps: [say(SETS_ZH, twoSets), say('那个不要了', unchanged, asks)], checks: [noErrors] },
  { id: 'a07', lang: 'ZH', title: '"饮料换成雪碧": both or ask, never one picked', steps: [say(SETS_ZH, twoSets), say('饮料换成雪碧', bothOrNeither(['sprite']))], checks: [noErrors] },
  { id: 'a20', lang: 'BM', title: '"Tukar yang satu lagi jadi besar" with nothing before it', steps: [say(SETS_MS, twoSets), say('tukar yang satu lagi jadi besar', unchanged, asks)], checks: [noErrors] },

  // ── Same product twice, told apart only by their options ──
  {
    id: 'a08',
    lang: 'EN',
    title: '"Remove it" with two different Big Macs, then "the extra cheese one"',
    steps: [say('Two big macs ala carte, one no onion and one extra cheese.', twoBigMacs), say('remove it', unchanged, asks), say('the extra cheese one', after(is(['big-mac', 'alacarte', undefined, undefined, 'no-onion'])))],
    checks: [noErrors],
  },
  {
    id: 'a21',
    lang: 'EN',
    title: '"Make the no onion one a set" picks it by its option',
    steps: [say('Two big macs ala carte, one no onion and one extra cheese.', twoBigMacs), say('make the no onion one a set', after(is(['big-mac', 'meal', undefined, undefined, 'no-onion'], ['big-mac', 'alacarte', undefined, undefined, 'extra-cheese']))), pick('meal-M')],
    checks: [noErrors],
  },

  // ── Clear references must not be over-asked ──
  { id: 'a09', lang: 'EN', title: 'One set, "make it large": done without asking', steps: [say('a mcchicken set', after(is(['mcchicken', 'meal', 'M']))), say('make it large', changed, after(is(['mcchicken', 'meal', 'L'])))], checks: [noErrors] },
  { id: 'a18', lang: 'EN', title: '"Cancel the big mac" with two sets: done without asking', steps: [say(SETS, twoSets), say('cancel the big mac', after(is(['mcchicken', 'meal', 'M'])))], checks: [noErrors] },
  {
    id: 'a10',
    lang: 'EN',
    title: '"Make that one large" right after adding the McChicken: the McChicken or a question, never the Big Mac',
    steps: [
      say('a big mac set', after(is(['big-mac', 'meal', 'M']))),
      say('add a mcchicken set too', twoSets),
      say('make that one large', (b, a) => (unchanged(b, a, undefined) === null ? null : is(['big-mac', 'meal', 'M'], ['mcchicken', 'meal', 'L'])(a))),
    ],
    checks: [noErrors],
  },

  // ── Undo and "never mind" ──
  { id: 'a11', lang: 'EN', title: '"Undo that" after a change', steps: [say(SETS, twoSets), say('make the big mac large', after(is(['big-mac', 'meal', 'L'], ['mcchicken', 'meal', 'M']))), say('undo that', twoSets)], checks: [noErrors] },
  { id: 'a12', lang: 'EN', title: '"Never mind" after a question changes nothing', steps: [say(SETS, twoSets), say('change that drink', unchanged), say('actually never mind', unchanged)], checks: [noErrors] },
  { id: 'a13', lang: 'BM', title: '"Eh tak jadi" undoes the change', steps: [say(SETS_MS, twoSets), say('tukar big mac jadi besar', after(is(['big-mac', 'meal', 'L'], ['mcchicken', 'meal', 'M']))), say('eh tak jadi', twoSets)], checks: [noErrors] },
  { id: 'a14', lang: 'ZH', title: '"算了，撤销吧" undoes the change', steps: [say(SETS_ZH, twoSets), say('巨无霸换大份', after(is(['big-mac', 'meal', 'L'], ['mcchicken', 'meal', 'M']))), say('算了，撤销吧', twoSets)], checks: [noErrors] },
  { id: 'a15', lang: 'MIX', title: '"No, the other one" after the wrong item was changed', steps: [say(SETS, twoSets), say('make the big mac large', after(is(['big-mac', 'meal', 'L'], ['mcchicken', 'meal', 'M']))), say('no la, the other one', after(is(['big-mac', 'meal', 'M'], ['mcchicken', 'meal', 'L'])))], checks: [noErrors] },
  { id: 'a19', lang: 'ZH', title: '"另一个也要大份" after one was made large', steps: [say(SETS_ZH, twoSets), say('巨无霸换大份', after(is(['big-mac', 'meal', 'L'], ['mcchicken', 'meal', 'M']))), say('另一个也要大份', after(is(['big-mac', 'meal', 'L'], ['mcchicken', 'meal', 'L'])))], checks: [noErrors] },

  // ── Other order shapes ──
  { id: 'a16', lang: 'EN', title: '"Remove the drink" when only one set has a drink: the set stays a set', steps: [say('A Big Mac set and a McChicken ala carte.', setAndAlone), say('remove the drink', unchanged)], checks: [noErrors] },
  { id: 'a17', lang: 'EN', title: '"Remove one" with three different items', steps: [say('A Big Mac set, a McChicken set and a large Coke.', threeLines), say('remove one', unchanged, asks)], checks: [noErrors] },
  {
    id: 'a22',
    lang: 'MIX',
    title: '"Change the drink" asked, then "the mcchicken, sprite"',
    steps: [say(SETS, twoSets), say('change the drink', unchanged, asks), say('the mcchicken one, sprite', after(is(['big-mac', 'meal', 'M', 'coke'], ['mcchicken', 'meal', 'M', 'sprite'])))],
    checks: [noErrors],
  },
]

export { is as orderIs }

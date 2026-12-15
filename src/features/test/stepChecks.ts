import type { LineItem } from '@/data/types'
import type { StepCheck } from './cases'

/** Per-step checks: what one message did to the order, and what the reply said about it. */

const describe = (lines: LineItem[]) =>
  lines.map((l) => `${l.qty}× ${l.productId} (${[l.mode, l.size, l.drinkId, ...l.modifiers].filter(Boolean).join(' ')})`).join('; ') || 'empty'

const lineKey = (l: LineItem) => JSON.stringify([l.productId, l.mode, l.size ?? '', l.drinkId ?? '', l.sideId ?? '', l.flavour ?? '', [...l.modifiers].sort(), l.note ?? ''])

/** The order's contents, ignoring line ids and how units are split into lines. */
export function cartKey(lines: LineItem[]): string {
  const units = new Map<string, number>()
  for (const l of lines) units.set(lineKey(l), (units.get(lineKey(l)) ?? 0) + l.qty)
  return [...units].map(([k, n]) => `${n}×${k}`).sort().join('|')
}

/** The message left the order exactly as it was. */
export const unchanged: StepCheck = (before, after) => (cartKey(before) === cartKey(after) ? null : `order changed: ${describe(before)} → ${describe(after)}`)

/** The message changed the order. */
export const changed: StepCheck = (before, after) => (cartKey(before) !== cartKey(after) ? null : `order did not change (${describe(after)})`)

/** The reply asks the guest something (a which-item card, item buttons, or a question in words); "Is that all?" doesn't count. */
export const asks: StepCheck = (_b, _a, reply) => {
  if (!reply) return 'no reply'
  const buttons = reply.blocks.some((b) => b.type === 'choices' && !b.selected && !b.options[0]?.id.startsWith('f_'))
  return buttons || /[?？]/.test(reply.text) ? null : `does not ask: "${reply.text.slice(0, 90)}"`
}

/** Test oracle for replies that claim a change ("I've removed…", "dah tukar", "已经换成"). */
const CLAIM =
  /\b(?:added|removed|changed|updated|swapped|switched|replaced|upsized|cancell?ed|restored|undone|made it|taken off|took off)\b|\b(?:dah|sudah|telah)\s+(?:\w+\s+)?(?:tambah|buang|tukar|ubah|batal)|\b(?:ditambah|dibuang|ditukar|diubah|dibatalkan)\b|已(?:经)?(?:为您|帮您|帮你|给您)?(?:加|添加|删|删除|去掉|改|更改|换|取消|恢复|撤销)/i
const NO_CHANGE = /\b(?:nothing (?:has |was )?(?:been )?changed|no changes?|not (?:been )?(?:changed|added|removed)|haven'?t (?:changed|added|removed)|unchanged|didn'?t change)\b|tiada perubahan|tak (?:ada )?(?:apa[- ]apa )?(?:ubah|tukar)|belum|没有(?:改|加|换|删|变)|没变|未(?:改|更改)/i

/** When the order didn't change, the reply must not say it did. */
/** A negated statement claims nothing ("I haven't removed anything", "the Sundae wasn't added", "belum ditambah"). */
const NEGATED = /n't\b|\b(?:not|nothing|never|no longer)\b|\b(?:belum|tidak|tak|tiada|bukan)\b|没|未|还没/i

/** Sentences that say something changed: questions ("Which set should have onions added back?") and negations don't. */
const claimsIn = (text: string) =>
  text
    .replace(/[’‘]/g, "'")
    .split(/(?<=[.!?。！？;；])\s*/)
    .filter((x) => x.trim() && !/[?？]\s*$/.test(x) && CLAIM.test(x) && !NO_CHANGE.test(x) && !NEGATED.test(x))

export const noClaim: StepCheck = (before, after, reply) => {
  if (!reply || cartKey(before) !== cartKey(after)) return null
  const claims = claimsIn(reply.text)
  return claims.length ? `claims a change that didn't happen: "${claims[0].slice(0, 110)}"` : null
}

/** A check on the order after the step. */
export const after =
  (fn: (lines: LineItem[]) => string | null): StepCheck =>
  (_b, a) =>
    fn(a)

/** The order after the step, in short words (for failure messages). */
export { describe as describeOrder }

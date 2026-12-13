import type { UIBlock } from '@/ai/types'
import { sleep } from '@/lib/id'
import { orderService } from '@/services/localOrderService'
import { useChat } from '@/store/chat'
import { useCart } from '@/store/cart'
import { ordersForSession, useOrders } from '@/store/orders'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'
import { addFromUi } from '@/features/customer/cartActions'
import type { Scenario, Step } from './scenarios'

export type Progress = { scenarioId: string; step: number; total: number; done: boolean; stopped?: boolean }

let token = 0
export const stopScenario = () => void token++

const isWide = (ch: string) => /[　-鿿஀-௿]/.test(ch)

async function waitIdle(alive: () => boolean) {
  for (let i = 0; i < 300 && alive(); i++) {
    const { thinking, submitting } = useChat.getState()
    if (!thinking && !submitting) return
    await sleep(80)
  }
}

/** Give the audience time to read the last reply before the next step. */
async function readingPause() {
  const last = useChat.getState().messages.at(-1)
  const words = last?.role === 'assistant' ? last.text.length : 0
  const blocks = last?.role === 'assistant' ? last.blocks.length : 0
  await sleep(900 + Math.min(1800, words * 18) + blocks * 450)
}

function lastAssistantEl(): HTMLElement | null {
  const last = [...useChat.getState().messages].reverse().find((m) => m.role === 'assistant')
  return last ? (document.querySelector(`[data-msg="${last.id}"]`) as HTMLElement | null) : null
}

async function press(el: HTMLElement) {
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  await sleep(550)
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.94)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' })
  await sleep(140)
  el.click()
}

async function typeAndSend(text: string, alive: () => boolean) {
  const chat = useChat.getState()
  let typed = ''
  for (const ch of text) {
    if (!alive()) return
    typed += ch
    chat.setDraft(typed)
    await sleep(isWide(ch) ? 75 : 34)
  }
  await sleep(380)
  if (!alive()) return
  await useChat.getState().send(text)
}

async function perform(step: Step, alive: () => boolean) {
  const sessionId = useChat.getState().sessionId
  switch (step.do) {
    case 'say':
      return typeAndSend(step.text, alive)

    case 'tap': {
      const msg = [...useChat.getState().messages].reverse().find((m) => m.blocks.some((b) => b.type === 'choices' && !b.selected))
      const block = msg?.blocks.find((b): b is Extract<UIBlock, { type: 'choices' }> => b.type === 'choices')
      const option = block?.options[step.option] ?? block?.options[0]
      if (!msg || !option) return
      const el = document.querySelector(`[data-choice="${option.id}"]`) as HTMLElement | null
      if (el) await press(el)
      else await useChat.getState().choose(msg.id, option.id)
      await sleep(200)
      return waitIdle(alive)
    }

    case 'add': {
      const scope = lastAssistantEl() ?? document
      const btn = scope.querySelector(`[data-product="${step.productId}"] [data-add]`) as HTMLElement | null
      if (btn) return press(btn)
      addFromUi([{ productId: step.productId, quantity: 1, ...step.fallback }])
      return
    }

    case 'review':
      useUi.getState().openSheet('review')
      return sleep(1600)

    case 'submit': {
      const inline = lastAssistantEl()?.querySelector('[data-submit]:not([disabled])') as HTMLElement | null
      if (inline) {
        await press(inline)
        await sleep(200)
        return waitIdle(alive)
      }
      if (!useCart.getState().lines.length) return
      useUi.getState().openSheet('review')
      await sleep(1700)
      if (!alive()) return
      // Tap the sheet's own button, so the audience sees exactly what a guest would.
      const btn = document.querySelector('[data-sheet-submit]:not([disabled])') as HTMLElement | null
      if (btn) {
        await press(btn)
        await sleep(200)
        await waitIdle(alive)
        return
      }
      await useChat.getState().submitOrder()
      useUi.getState().closeSheet()
      return
    }

    case 'kitchen': {
      const order = ordersForSession(useOrders.getState().orders, sessionId)[0]
      if (order) orderService.setStatus(order.id, step.status)
      return sleep(400)
    }

    case 'staffAck': {
      const calls = useOrders.getState().staffCalls.filter((c) => c.sessionId === sessionId && !c.acknowledged)
      calls.forEach((c) => orderService.acknowledgeStaff(c.id))
      return sleep(400)
    }

    case 'pause':
      return sleep(step.ms)
  }
}

export async function runScenario(s: Scenario, onProgress?: (p: Progress) => void) {
  const my = ++token
  const alive = () => my === token
  const total = s.steps.length

  useUi.getState().closeItem()
  useUi.getState().closeSheet()
  useChat.getState().reset()
  // Every guest starts in English (the QR default) so auto-detection is visible.
  useSettings.getState().setLang('en')
  if (useSettings.getState().textSize === 'large') useSettings.getState().toggleTextSize()
  await sleep(900)

  for (let i = 0; i < total; i++) {
    if (!alive()) return onProgress?.({ scenarioId: s.id, step: i, total, done: false, stopped: true })
    onProgress?.({ scenarioId: s.id, step: i, total, done: false })
    await waitIdle(alive)
    if (i > 0 && s.steps[i - 1].do !== 'pause') await readingPause()
    if (!alive()) return onProgress?.({ scenarioId: s.id, step: i, total, done: false, stopped: true })
    try {
      await perform(s.steps[i], alive)
    } catch (err) {
      console.error('[demo] step failed', s.steps[i], err)
    }
  }
  await waitIdle(alive)
  if (alive()) onProgress?.({ scenarioId: s.id, step: total, total, done: true })
}

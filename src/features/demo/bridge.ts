import { useEffect } from 'react'
import { failNextAgentReply } from '@/ai/mock/mockAgent'
import { orderService } from '@/services/remoteOrderService'
import { useChat } from '@/store/chat'
import { useCart } from '@/store/cart'
import { useSettings } from '@/store/settings'
import { useUi } from '@/store/ui'
import { runScenario, stopScenario, type Progress } from './runner'
import { scenarioById } from './scenarios'

/** Messages the presenter view sends to the embedded customer phone. */
export type DemoCommand =
  | { source: 'mcd-demo'; type: 'run'; id: string }
  | { source: 'mcd-demo'; type: 'stop' }
  | { source: 'mcd-demo'; type: 'restart' }
  | { source: 'mcd-demo'; type: 'failAi' }
  | { source: 'mcd-demo'; type: 'failSubmit'; on: boolean }
  /** Presenter screens are large: scale the phone's whole interface (it is sized in rem). */
  | { source: 'mcd-demo'; type: 'zoom'; value: number }

export type DemoEvent =
  | { source: 'mcd-customer'; type: 'progress'; progress: Progress }
  | { source: 'mcd-customer'; type: 'ready'; sessionId: string }
  /** The phone started a new guest visit (Start over): the demo kitchen follows its orders. */
  | { source: 'mcd-customer'; type: 'session'; sessionId: string }

export function restartTable() {
  stopScenario()
  useUi.getState().closeItem()
  useUi.getState().closeSheet()
  useCart.getState().finishEdit()
  useChat.getState().reset()
  useSettings.getState().setLang('en')
  if (useSettings.getState().textSize === 'large') useSettings.getState().toggleTextSize()
}

export function handleDemoCommand(cmd: DemoCommand, report?: (p: Progress) => void) {
  switch (cmd.type) {
    case 'run': {
      const s = scenarioById(cmd.id)
      if (s) void runScenario(s, report)
      return
    }
    case 'stop':
      return stopScenario()
    case 'restart':
      return restartTable()
    case 'failAi':
      return failNextAgentReply()
    case 'failSubmit':
      return orderService.setFailNextSubmit(cmd.on)
    case 'zoom': {
      const z = Math.min(1.3, Math.max(1, Number(cmd.value) || 1))
      document.documentElement.style.setProperty('--embed-zoom', String(z))
      return
    }
  }
}

/** Customer side: listen to the presenter (parent window) when embedded. */
export function useDemoBridge(enabled: boolean) {
  useEffect(() => {
    if (!enabled || window.parent === window) return
    const post = (e: DemoEvent) => window.parent.postMessage(e, window.location.origin)
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return
      const cmd = e.data as DemoCommand
      if (cmd?.source !== 'mcd-demo') return
      handleDemoCommand(cmd, (progress) => post({ source: 'mcd-customer', type: 'progress', progress }))
    }
    window.addEventListener('message', onMessage)
    post({ source: 'mcd-customer', type: 'ready', sessionId: useChat.getState().sessionId })
    const off = useChat.subscribe((s, prev) => {
      if (s.sessionId !== prev.sessionId) post({ source: 'mcd-customer', type: 'session', sessionId: s.sessionId })
    })
    return () => {
      window.removeEventListener('message', onMessage)
      off()
    }
  }, [enabled])
}

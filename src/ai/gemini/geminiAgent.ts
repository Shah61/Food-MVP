import { detectLanguage } from '../mock/language'
import { buildSystemPrompt } from '../systemPrompt'
import { TOOL_DECLARATIONS } from '../tools'
import type { AgentContext, AgentInput, AgentReply, ChoiceOption, OrderingAgent, ToolCall } from '../types'
import { uid } from '@/lib/id'

/**
 * Gemini adapter — NOT active in the MVP (the mock agent is used by default).
 *
 * To switch on:
 *   1. Deploy a tiny server endpoint that forwards the request body below to
 *      https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent
 *      with your API key (never ship the key to the browser).
 *   2. Set VITE_AI_PROVIDER=gemini and VITE_AGENT_ENDPOINT=https://your-server/agent
 *
 * Every function call Gemini returns is mapped 1:1 onto the ToolCall union the
 * UI already renders, so no component changes are needed.
 */

interface GeminiPart {
  text?: string
  functionCall?: { name: string; args: Record<string, unknown> }
}

export class GeminiAgent implements OrderingAgent {
  readonly name = 'gemini'

  constructor(
    private endpoint: string,
    private model = 'gemini-2.5-flash',
  ) {}

  async respond(input: AgentInput, ctx: AgentContext): Promise<AgentReply> {
    // The orchestrator has already appended this message to the history.
    const last = ctx.history[ctx.history.length - 1]
    const history = last?.role === 'user' && last.text === input.text ? ctx.history.slice(0, -1) : ctx.history
    const contents = [
      ...history
        .filter((m) => m.role !== 'event' && m.text)
        .slice(-12)
        .map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] })),
      { role: 'user', parts: [{ text: input.text }] },
    ]

    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.model,
        systemInstruction: { parts: [{ text: buildSystemPrompt(ctx) }] },
        contents,
        tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
        toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
        generationConfig: { temperature: 0.4 },
      }),
    })
    if (!res.ok) throw new Error(`Agent endpoint ${res.status}`)
    const data = await res.json()
    const parts: GeminiPart[] = data?.candidates?.[0]?.content?.parts ?? []

    const text = parts.map((p) => p.text ?? '').join('').trim()
    const toolCalls: ToolCall[] = parts
      .filter((p) => p.functionCall)
      .map((p) => normaliseCall(p.functionCall!.name, p.functionCall!.args ?? {}))
      .filter((c): c is ToolCall => c !== null)

    return { lang: detectLanguage(input.text, ctx.lang).lang, text, toolCalls }
  }
}

function normaliseCall(name: string, args: Record<string, unknown>): ToolCall | null {
  switch (name) {
    case 'show_choices': {
      const options = ((args.options as Partial<ChoiceOption>[]) ?? []).map((o) => ({
        id: uid('c_'),
        label: String(o.label ?? ''),
        tone: o.tone,
        say: o.say ?? String(o.label ?? ''),
        decline: o.decline,
      }))
      return { name, args: { options } }
    }
    case 'add_to_order':
    case 'update_order_item':
    case 'remove_from_order':
    case 'clear_order':
    case 'show_products':
    case 'show_order_review':
    case 'submit_order':
    case 'show_order_status':
    case 'edit_submitted_order':
    case 'cancel_submitted_order':
    case 'call_staff':
      return { name, args } as ToolCall
    default:
      console.warn('Unknown tool from model:', name)
      return null
  }
}

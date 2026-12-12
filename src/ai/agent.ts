import { GeminiAgent } from './gemini/geminiAgent'
import { MockAgent } from './mock/mockAgent'
import { OpenRouterAgent } from './openrouter/openRouterAgent'
import type { OrderingAgent } from './types'

/** "openrouter" = real LLM via /api/agent; anything else = offline rule-based mock. */
export const AI_PROVIDER = import.meta.env.VITE_AI_PROVIDER ?? 'mock'

/**
 * Picks the ordering brain.
 * - VITE_AI_PROVIDER=openrouter: real LLM through our /api/agent endpoint (key stays on the server).
 * - VITE_AI_PROVIDER=gemini + VITE_AGENT_ENDPOINT: older Gemini adapter.
 * - unset: offline mock agent.
 */
function createAgent(): OrderingAgent {
  if (AI_PROVIDER === 'openrouter') return new OpenRouterAgent('/api/agent')
  const endpoint = import.meta.env.VITE_AGENT_ENDPOINT
  if (AI_PROVIDER === 'gemini' && endpoint) return new GeminiAgent(endpoint, import.meta.env.VITE_GEMINI_MODEL)
  return new MockAgent()
}

export const agent: OrderingAgent = createAgent()

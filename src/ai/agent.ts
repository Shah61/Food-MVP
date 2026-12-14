import { MockAgent } from './mock/mockAgent'
import { OpenRouterAgent } from './openrouter/openRouterAgent'
import type { OrderingAgent } from './types'
import { apiUrl } from '@/lib/api'

/** "openrouter" = real LLM via /api/agent; anything else = offline rule-based mock. */
export const AI_PROVIDER = import.meta.env.VITE_AI_PROVIDER ?? 'mock'

/**
 * Picks the ordering brain.
 * - VITE_AI_PROVIDER=openrouter: real LLM through the backend's /api/agent (key stays on the server).
 *   The model is chosen on the backend (OPENROUTER_MODEL), e.g. google/gemini-2.5-flash for Gemini.
 * - unset: offline mock agent.
 */
function createAgent(): OrderingAgent {
  if (AI_PROVIDER === 'openrouter') return new OpenRouterAgent(apiUrl('/api/agent'))
  return new MockAgent()
}

export const agent: OrderingAgent = createAgent()

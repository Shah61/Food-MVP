import { GeminiAgent } from './gemini/geminiAgent'
import { MockAgent } from './mock/mockAgent'
import type { OrderingAgent } from './types'

/**
 * Picks the ordering brain. The MVP runs fully offline on the mock agent.
 * Set VITE_AI_PROVIDER=gemini and VITE_AGENT_ENDPOINT to use Gemini.
 */
function createAgent(): OrderingAgent {
  const provider = import.meta.env.VITE_AI_PROVIDER
  const endpoint = import.meta.env.VITE_AGENT_ENDPOINT
  if (provider === 'gemini' && endpoint) return new GeminiAgent(endpoint, import.meta.env.VITE_GEMINI_MODEL)
  return new MockAgent()
}

export const agent: OrderingAgent = createAgent()

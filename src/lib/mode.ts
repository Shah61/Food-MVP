/**
 * Hands-free mode: with the real LLM, the AI does the ordering. Cards are for
 * looking at, there's no manual menu or cart editing, and checkout is the AI's
 * Yes/No card followed by payment. The offline mock keeps the tap-to-order UI.
 */
export const HANDS_FREE = import.meta.env.VITE_AI_PROVIDER === 'openrouter'

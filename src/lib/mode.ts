/**
 * Hands-free mode: with the real LLM, the AI does the ordering. Cards are for
 * looking at, there's no manual menu or cart editing, and checkout is the AI's
 * Yes/No card followed by payment. The offline mock keeps the tap-to-order UI.
 */
export const HANDS_FREE = import.meta.env.VITE_AI_PROVIDER === 'openrouter'

/**
 * `?debug=1` shows prototype internals such as the token and cost meter; `?debug=0` hides them. Remembered for this tab.
 * Only on a developer's computer: the production build has no debug mode at all.
 */
export const DEBUG = (() => {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false
  try {
    const q = new URLSearchParams(window.location.search).get('debug')
    if (q !== null) sessionStorage.setItem('debug', q)
    return sessionStorage.getItem('debug') === '1'
  } catch {
    return false
  }
})()

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Lang } from '@/data/types'
import { LANG_META, translate, type StringKey } from '@/i18n/strings'

interface SettingsState {
  lang: Lang
  textSize: 'normal' | 'large'
  setLang: (lang: Lang) => void
  toggleTextSize: () => void
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      lang: 'en',
      textSize: 'normal',
      setLang: (lang) => set({ lang }),
      toggleTextSize: () => set((s) => ({ textSize: s.textSize === 'normal' ? 'large' : 'normal' })),
    }),
    { name: 'mcd.settings.v1' },
  ),
)

/** Translation hook bound to the current UI language. */
export function useT() {
  const lang = useSettings((s) => s.lang)
  return (key: StringKey, vars?: Record<string, string | number>) => translate(lang, key, vars)
}

/** Keep <html lang> and the text-size attribute in sync. */
export function applyDocumentSettings(lang: Lang, textSize: 'normal' | 'large') {
  document.documentElement.lang = LANG_META[lang].htmlLang
  document.documentElement.dataset.text = textSize
}

// A dev-server hot update re-runs this file and would leave two copies of this saved store, each writing
// over the other's save (the demo page lost chat messages this way). Reload the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload())

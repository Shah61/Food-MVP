import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Lang } from '@/data/types'
import { LANG_META, translate, type StringKey } from '@/i18n/strings'

interface SettingsState {
  lang: Lang
  textSize: 'normal' | 'large'
  speakReplies: boolean
  setLang: (lang: Lang) => void
  toggleTextSize: () => void
  setSpeak: (on: boolean) => void
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      lang: 'en',
      textSize: 'normal',
      speakReplies: false,
      setLang: (lang) => set({ lang }),
      toggleTextSize: () => set((s) => ({ textSize: s.textSize === 'normal' ? 'large' : 'normal' })),
      setSpeak: (speakReplies) => set({ speakReplies }),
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

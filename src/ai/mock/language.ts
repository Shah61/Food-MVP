import type { Lang } from '@/data/types'
import { PRODUCTS } from '../../data/menu'
import { ENGLISH_MARKERS, MALAY_MARKERS } from './lexicon'
import { blank, findAll, normalise } from './text'

// Product names are shared across languages ("Ayam Goreng", "Nasi Lemak"), so we
// blank them out before scoring Malay vs English.
const PRODUCT_WORDS = PRODUCTS.flatMap((p) => [p.name, ...p.aliases])

export interface LanguageGuess {
  lang: Lang
  /** Customer mixed English and Malay (Manglish). */
  mixed: boolean
  confident: boolean
}

/**
 * Detects the customer's language. Script decides Chinese/Tamil instantly;
 * Malay vs English is scored on function words so Manglish ("tambah satu lagi
 * Coke", "make it besar") resolves to the dominant language.
 */
export function detectLanguage(text: string, fallback: Lang): LanguageGuess {
  if (/[㐀-鿿]/.test(text)) return { lang: 'zh', mixed: /[a-z]{3,}/i.test(text), confident: true }
  if (/[஀-௿]/.test(text)) return { lang: 'ta', mixed: /[a-z]{3,}/i.test(text), confident: true }

  const s = normalise(text)
  const stripped = blank(s, findAll(s, PRODUCT_WORDS))
  const ms = findAll(stripped, MALAY_MARKERS).length
  const en = findAll(stripped, ENGLISH_MARKERS).length

  if (ms === 0 && en === 0) return { lang: fallback, mixed: false, confident: false }
  if (ms > 0 && ms >= en * 0.6) return { lang: 'ms', mixed: en > 0, confident: ms >= 2 }
  return { lang: 'en', mixed: ms > 0, confident: en >= 2 }
}

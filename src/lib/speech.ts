import type { Lang } from '@/data/types'
import { LANG_META } from '@/i18n/strings'

// ── Speech-to-text (Web Speech API) ──────────────────────────
interface RecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

type RecognitionCtor = new () => RecognitionLike

export function getRecognition(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const speechSupported = () => typeof window !== 'undefined' && !!getRecognition()

export function listen(
  lang: Lang,
  handlers: { onInterim: (t: string) => void; onFinal: (t: string) => void; onEnd: () => void; onError: (e: string) => void },
) {
  const Ctor = getRecognition()
  if (!Ctor) {
    handlers.onError('unsupported')
    return () => {}
  }
  const r = new Ctor()
  r.lang = LANG_META[lang].speech
  r.interimResults = true
  r.continuous = false
  r.maxAlternatives = 1
  let finalText = ''
  r.onresult = (e) => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i]
      if (res.isFinal) finalText += res[0].transcript
      else interim += res[0].transcript
    }
    handlers.onInterim((finalText + ' ' + interim).trim())
  }
  r.onerror = (e) => handlers.onError(e.error)
  r.onend = () => {
    if (finalText.trim()) handlers.onFinal(finalText.trim())
    handlers.onEnd()
  }
  r.start()
  return () => r.stop()
}

// ── Text-to-speech ───────────────────────────────────────────
export function speak(text: string, lang: Lang) {
  if (!('speechSynthesis' in window)) return
  const clean = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim()
  if (!clean) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(clean)
  u.lang = LANG_META[lang].speech
  u.rate = 0.95
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(LANG_META[lang].speech.slice(0, 2)))
  if (voice) u.voice = voice
  window.speechSynthesis.speak(u)
}

export const stopSpeaking = () => {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}

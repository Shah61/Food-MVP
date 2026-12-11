import { Check, RotateCcw, Volume2 } from 'lucide-react'
import { Sheet } from '@/components/ui/Sheet'
import { Segmented } from '@/components/ui/primitives'
import { LANGS, type Lang } from '@/data/types'
import { LANG_META, translate } from '@/i18n/strings'
import { cn } from '@/lib/cn'
import { stopSpeaking } from '@/lib/speech'
import { useChat } from '@/store/chat'
import { useSettings, useT } from '@/store/settings'
import { useUi } from '@/store/ui'

const HELLO: Record<Lang, string> = { en: 'Hello! What would you like?', ms: 'Hai! Nak makan apa?', zh: '您好！想吃点什么？', ta: 'வணக்கம்! என்ன வேண்டும்?' }

export function SettingsSheet() {
  const t = useT()
  const open = useUi((u) => u.sheet === 'settings')
  const close = useUi((u) => u.closeSheet)
  const { lang, setLang, textSize, toggleTextSize, speakReplies, setSpeak } = useSettings()
  const reset = useChat((s) => s.reset)

  return (
    <Sheet open={open} onClose={close} closeLabel={t('close')} title={t('header.lang')}>
      <div className="space-y-2 px-5">
        {LANGS.map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => {
              setLang(l)
              setTimeout(close, 180)
            }}
            aria-pressed={lang === l}
            className={cn(
              'flex min-h-[4.2rem] w-full items-center gap-4 rounded-[20px] border-2 bg-paper px-4 text-left transition active:scale-[0.99]',
              lang === l ? 'border-ink' : 'border-line',
            )}
          >
            <span className="grid size-11 place-items-center rounded-full bg-cream-2 font-display text-[0.95rem] font-bold">{LANG_META[l].short}</span>
            <span className="flex-1">
              <span className="block text-[1.1rem] font-bold">{LANG_META[l].native}</span>
              <span className="block text-[0.9rem] text-muted">{HELLO[l]}</span>
            </span>
            {lang === l && (
              <span className="grid size-8 place-items-center rounded-full bg-ink text-cream">
                <Check className="size-4" strokeWidth={3} />
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-5 px-5 pb-8">
        <div>
          <p className="mb-2 font-bold">{t('header.text')}</p>
          <Segmented
            value={textSize}
            onChange={(v) => v !== textSize && toggleTextSize()}
            options={[
              { value: 'normal', label: <span className="text-[1rem]">A · {t('text.normal')}</span> },
              { value: 'large', label: <span className="text-[1.25rem]">A · {t('text.large')}</span> },
            ]}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            if (speakReplies) stopSpeaking()
            setSpeak(!speakReplies)
          }}
          aria-pressed={speakReplies}
          className="flex min-h-14 w-full items-center gap-3 rounded-[18px] bg-paper px-4 text-left ring-1 ring-line"
        >
          <Volume2 className="size-5" />
          <span className="flex-1 font-semibold">{t('header.speak')}</span>
          <span className={cn('relative h-7 w-12 rounded-full transition', speakReplies ? 'bg-green' : 'bg-line-2')}>
            <span className={cn('absolute top-1 size-5 rounded-full bg-white shadow transition-all', speakReplies ? 'left-6' : 'left-1')} />
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            reset()
            close()
          }}
          className="flex min-h-12 items-center gap-2 rounded-full px-1 font-semibold text-red"
        >
          <RotateCcw className="size-4" /> {translate(lang, 'header.restart')}
        </button>
      </div>
    </Sheet>
  )
}

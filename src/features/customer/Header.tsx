import { BookOpen, Globe } from 'lucide-react'
import { BrandMark } from '@/components/ui/primitives'
import { RESTAURANT } from '@/data/menu'
import { LANG_META } from '@/i18n/strings'
import { cn } from '@/lib/cn'
import { useChat } from '@/store/chat'
import { useSettings, useT } from '@/store/settings'
import { useUi } from '@/store/ui'
import { toast } from '@/store/toasts'
import { HANDS_FREE } from '@/lib/mode'

export function Header() {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const textSize = useSettings((s) => s.textSize)
  const toggleText = useSettings((s) => s.toggleTextSize)
  const table = useChat((s) => s.table)
  const openSheet = useUi((u) => u.openSheet)

  const pill = 'inline-flex h-11 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-[0.9rem] font-bold text-ink shadow-card transition active:scale-95'

  return (
    <header className="@container z-30 shrink-0 border-b border-line bg-cream pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-[4.1rem] max-w-[560px] items-center gap-2.5 px-3.5 @max-[22rem]:gap-2 @max-[22rem]:px-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-red text-gold shadow-[0_6px_14px_-8px_rgb(218_41_28/0.9)] @max-[22rem]:hidden">
          <BrandMark className="size-7" />
        </span>
        <div className="min-w-0 leading-tight">
          <p className="truncate font-display text-[1.08rem] font-bold tracking-tight">{RESTAURANT.name}</p>
          <p className="truncate text-[0.82rem] font-medium text-muted">
            <span className="font-bold text-ink">{t('table')} {table}</span> · {RESTAURANT.branch}
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {!HANDS_FREE && (
            <button type="button" onClick={() => openSheet('menu')} className={pill} aria-label={t('header.menu')}>
              <BookOpen className="size-[1.1rem]" />
              <span className="@max-[24rem]:hidden">{t('header.menu')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              toggleText()
              toast({ tone: 'info', text: `${t('header.text')}: ${textSize === 'normal' ? t('text.large') : t('text.normal')}` })
            }}
            className={cn(pill, 'w-11 justify-center px-0', textSize === 'large' && 'bg-ink text-cream')}
            aria-label={t('header.text')}
            aria-pressed={textSize === 'large'}
          >
            <span className="font-display text-[0.95rem]">A</span>
            <span className="-ml-1 font-display text-[1.25rem] leading-none">A</span>
          </button>
          <button type="button" onClick={() => openSheet('settings')} className={pill} aria-label={t('header.lang')}>
            <Globe className="size-[1.1rem]" />
            {LANG_META[lang].short}
          </button>
        </div>
      </div>
    </header>
  )
}

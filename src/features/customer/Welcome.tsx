import { motion } from 'motion/react'
import { BookOpen, ChevronRight, Mic, Plus } from 'lucide-react'
import { getProduct } from '@/data/menu'
import { FoodImage, Price } from '@/components/ui/primitives'
import { useChat } from '@/store/chat'
import { useSettings, useT } from '@/store/settings'
import { useUi } from '@/store/ui'
import type { StringKey } from '@/i18n/strings'
import { speechSupported } from '@/lib/speech'
import { addFromUi } from './cartActions'
import { useRef } from 'react'
import { HANDS_FREE } from '@/lib/mode'

const STARTERS: { key: string; img: string }[] = [
  { key: 's.budget', img: 'big-mac' },
  { key: 's.kids', img: 'hm-nuggets' },
  { key: 's.spicy', img: 'spicy-chicken-mcdeluxe' },
  { key: 's.drinks', img: 'iced-milo' },
  { key: 's.breakfast', img: 'nasi-lemak' },
  { key: 's.deals', img: 'ayam-goreng' },
]

const fade = (i: number) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: 0.05 + i * 0.06, type: 'spring' as const, damping: 24, stiffness: 220 },
})

export function Welcome() {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const send = useChat((s) => s.send)
  const table = useChat((s) => s.table)
  const requestMic = useUi((u) => u.requestMic)
  const openSheet = useUi((u) => u.openSheet)
  const deal = getProduct('promo-spicy-duo')
  const dealImg = useRef<HTMLDivElement>(null)
  const [before, after] = t('welcome.headline').split('{craving}')

  return (
    <section className="pb-6 pt-7">
      <motion.p {...fade(0)} className="text-[1.02rem] font-bold text-red">
        {t('welcome.hello')}
      </motion.p>
      <motion.h1 {...fade(1)} className="mt-1 font-display text-[2.45rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-ink">
        {before}
        <span className="marker">{t('welcome.craving')}</span>
        {after}
      </motion.h1>
      <motion.p {...fade(2)} className="mt-3 max-w-[30rem] text-[1.08rem] leading-relaxed text-ink-2">
        {t('welcome.sub')}
      </motion.p>
      <motion.p {...fade(2)} className="mt-1.5 text-[0.9rem] font-medium text-muted">
        {t('welcome.langs')} · {t('table')} {table}
      </motion.p>

      {speechSupported() && (
        <motion.button
          {...fade(3)}
          type="button"
          onClick={requestMic}
          className="group mt-6 flex w-full items-center gap-4 rounded-[26px] bg-red p-3 pr-5 text-left text-white shadow-float transition active:scale-[0.99]"
        >
          <span className="relative grid size-14 shrink-0 place-items-center rounded-full bg-white text-red">
            <span className="absolute inset-0 animate-pulse-ring rounded-full bg-white/60" />
            <Mic className="relative size-7" strokeWidth={2.4} />
          </span>
          <span className="flex-1">
            <span className="block text-[1.15rem] font-bold leading-tight">{t('composer.mic')}</span>
            <span className="block text-[0.92rem] text-white/80">“{t('s.budget')}”</span>
          </span>
          <ChevronRight className="size-6 opacity-80 transition group-hover:translate-x-0.5" />
        </motion.button>
      )}

      <motion.p {...fade(4)} className="mb-2.5 mt-7 text-[0.95rem] font-semibold text-ink-2">
        {t('welcome.try')}
      </motion.p>
      <div className="grid grid-cols-2 gap-2.5">
        {STARTERS.map((s, i) => (
          <motion.button
            key={s.key}
            {...fade(4 + i * 0.5)}
            type="button"
            onClick={() => void send(t(s.key as StringKey), 'tap')}
            className="group relative flex min-h-[7rem] items-end overflow-hidden rounded-[22px] border border-line bg-paper p-3 text-left shadow-card transition hover:border-line-2 active:scale-[0.98]"
          >
            <FoodImage productId={s.img} className="absolute -right-2 -top-1.5 size-[4.9rem] rounded-full bg-paper transition group-hover:scale-105" imgClassName="p-1" plate={false} />
            <span className="relative text-[1rem] font-bold leading-tight">{t(`${s.key}.short` as StringKey)}</span>
          </motion.button>
        ))}
      </div>

      <motion.div {...fade(8)} className="mt-6 overflow-hidden rounded-[26px] bg-gold-soft ring-1 ring-gold/40">
        <div className="flex items-center gap-3 p-3 pr-4">
          <div ref={dealImg}>
            <FoodImage productId={deal.id} className="size-[5.5rem] shrink-0 rounded-[20px]" imgClassName="p-1.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[0.75rem] font-bold uppercase tracking-[0.14em] text-amber">{t('welcome.deal')}</p>
            <p className="font-display text-[1.15rem] font-bold leading-tight">{deal.name}</p>
            <p className="text-[0.85rem] leading-snug text-ink-2">{deal.desc[lang]}</p>
            <p className="mt-0.5 flex items-baseline gap-2">
              <Price value={deal.price} className="text-[1.2rem] text-red" />
              <s className="text-[0.85rem] text-faint">RM{deal.wasPrice?.toFixed(2)}</s>
            </p>
          </div>
          {!HANDS_FREE && <button
            type="button"
            aria-label={`${t('card.add')} ${deal.name}`}
            onClick={() => addFromUi([{ productId: deal.id }], dealImg.current)}
            className="grid size-12 shrink-0 place-items-center rounded-full bg-red text-white shadow-card active:scale-90"
          >
            <Plus className="size-6" strokeWidth={3} />
          </button>}
        </div>
      </motion.div>

      {!HANDS_FREE && <motion.div {...fade(9)} className="mt-6 flex flex-col items-center gap-2 text-center">
        <p className="text-[0.95rem] text-muted">{t('welcome.browse')}</p>
        <button
          type="button"
          onClick={() => openSheet('menu')}
          className="inline-flex min-h-12 items-center gap-2 rounded-full border-2 border-ink px-5 font-bold text-ink transition hover:bg-ink hover:text-cream"
        >
          <BookOpen className="size-5" /> {t('welcome.browseCta')}
        </button>
      </motion.div>}
    </section>
  )
}

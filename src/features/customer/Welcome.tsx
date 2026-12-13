import { motion } from 'motion/react'
import { ArrowRight, BookOpen } from 'lucide-react'
import { FoodImage } from '@/components/ui/primitives'
import { useChat } from '@/store/chat'
import { useT } from '@/store/settings'
import { useUi } from '@/store/ui'
import type { StringKey } from '@/i18n/strings'
import { HANDS_FREE } from '@/lib/mode'

/** Four things guests ask most, written the way they'd say them. Each one starts the conversation. */
const STARTERS: { key: StringKey; img: string }[] = [
  { key: 's.budget', img: 'big-mac' },
  { key: 's.kids', img: 'hm-nuggets' },
  { key: 's.spicy', img: 'spicy-chicken-mcdeluxe' },
  { key: 's.deals', img: 'ayam-goreng' },
]

const fade = (i: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: 0.05 + i * 0.06, type: 'spring' as const, damping: 26, stiffness: 240 },
})

/**
 * The first screen is a greeting, not a menu: one question, a hint that any language works,
 * and a few example requests. Everything else waits until the guest has said something.
 */
export function Welcome() {
  const t = useT()
  const send = useChat((s) => s.send)
  const openSheet = useUi((u) => u.openSheet)
  const [before, after] = t('welcome.headline').split('{craving}')

  return (
    <section className="guest-welcome pb-6 pt-8">
      <motion.p {...fade(0)} className="text-[1rem] font-semibold text-red">
        {t('welcome.hello')}
      </motion.p>
      <motion.h1 {...fade(1)} className="mt-1.5 font-display text-[2.35rem] font-extrabold leading-[1.04] tracking-[-0.035em] text-ink">
        {before}
        <span className="marker">{t('welcome.craving')}</span>
        {after}
      </motion.h1>
      <motion.p {...fade(2)} className="mt-3 max-w-[30rem] text-[1.06rem] leading-relaxed text-ink-2">
        {t('welcome.sub')}
      </motion.p>
      <motion.p {...fade(2)} className="mt-1.5 text-[0.88rem] text-muted">
        {t('welcome.langs')}
      </motion.p>

      <motion.p {...fade(3)} className="mt-8 text-[0.78rem] font-semibold uppercase tracking-[0.12em] text-muted">
        {t('welcome.try')}
      </motion.p>
      <ul className="guest-starters mt-1.5 divide-y divide-line border-y border-line">
        {STARTERS.map((s, i) => (
          <motion.li key={s.key} {...fade(3.5 + i * 0.5)}>
            <button
              type="button"
              onClick={() => void send(t(s.key), 'tap')}
              className="group flex min-h-[3.9rem] w-full items-center gap-3 py-2 text-left"
            >
              <FoodImage productId={s.img} className="size-11 shrink-0 rounded-full bg-paper" imgClassName="p-0.5" plate={false} />
              <span className="min-w-0 flex-1 text-[1.02rem] font-medium leading-snug text-ink">{t(s.key)}</span>
              <ArrowRight className="size-[1.1rem] shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-ink" />
            </button>
          </motion.li>
        ))}
      </ul>

      {!HANDS_FREE && (
        <motion.button
          {...fade(6)}
          type="button"
          onClick={() => openSheet('menu')}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full pr-2 text-[0.98rem] font-semibold text-ink-2 transition hover:text-ink"
        >
          <BookOpen className="size-[1.1rem]" /> {t('welcome.browseCta')}
        </motion.button>
      )}
    </section>
  )
}

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowUp, Check, ChefHat, Plus, RefreshCw, X } from 'lucide-react'
import { BrandMark, FoodImage, Price } from '@/components/ui/primitives'
import { say } from '@/ai/copy'
import { seedProduct as getProduct } from '@/data/seedMenu'
import type { Lang, LineItem } from '@/data/types'
import { LANG_META, translate } from '@/i18n/strings'
import { cn } from '@/lib/cn'
import { kitchenLine, lineDetails, lineTitle, linesTotal, unitPrice } from '@/lib/pricing'
import { buildLine } from '@/store/cart'

interface Scene {
  lang: Lang
  user: string
  reply: string
  number?: string
  lines?: LineItem[]
  cards?: string[]
}

// Step timeline inside each scene.
const TYPE = 0
const SENT = 1
const THINK = 2
const REPLY = 3
const CARD = 4
const TAP = 5
const DONE = 6

const meal = (productId: string, extra: Partial<Parameters<typeof buildLine>[0]> = {}) => buildLine({ productId, mode: 'meal', ...extra })

function useScenes(): Scene[] {
  return useMemo(
    () => [
      {
        lang: 'ms',
        user: 'Saya nak dua spicy chicken McDeluxe, satu tak nak sayur, air tukar Milo.',
        reply: say('ms', 'added', '2× Spicy Chicken McDeluxe Meal dengan Iced Milo, satu tanpa sayur'),
        number: 'A118',
        lines: [
          meal('spicy-chicken-mcdeluxe', { drinkId: 'iced-milo', modifiers: ['no-lettuce'], lineId: 'h1' }),
          meal('spicy-chicken-mcdeluxe', { drinkId: 'iced-milo', lineId: 'h2' }),
        ],
      },
      {
        lang: 'en',
        user: 'I’m hungry, what can I get for under RM20?',
        reply: say('en', 'budget', 20),
        cards: ['ayam-goreng', 'mcchicken', 'filet-o-fish'],
      },
      {
        lang: 'zh',
        user: '我要一个巨无霸套餐，饮料换美禄，还要一个苹果派',
        reply: say('zh', 'added', '1× 巨无霸套餐（冰美禄），1× 苹果派'),
        number: 'A119',
        lines: [meal('big-mac', { drinkId: 'iced-milo', lineId: 'h3' }), buildLine({ productId: 'apple-pie', lineId: 'h4' })],
      },
      {
        lang: 'ms',
        user: 'Boss, nak dua Ayam Goreng set spicy, 饮料要 Milo ya',
        reply: say('ms', 'added', '2× Ayam Goreng McD (2pc) Set · Pedas (Iced Milo)'),
        number: 'A120',
        lines: [meal('ayam-goreng', { quantity: 2, flavour: 'spicy', drinkId: 'iced-milo', lineId: 'h5' })],
      },
    ],
    [],
  )
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Counter = { get: () => number; set: (n: number) => void; subscribe: (l: () => void) => () => void }
function createCounter(): Counter {
  let value = 0
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set: (n) => {
      value = n
      listeners.forEach((l) => l())
    },
    subscribe: (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
  }
}

function TypedLine({ text, typing, counter, placeholder }: { text: string; typing: boolean; counter: Counter; placeholder: string }) {
  const n = useSyncExternalStore(counter.subscribe, counter.get)
  const show = typing && n > 0
  return (
    <span className={cn('min-w-0 flex-1 truncate text-[0.74rem]', show ? 'text-ink' : 'text-faint')}>
      {show ? [...text].slice(0, n).join('') : placeholder}
    </span>
  )
}

/** Self-playing hero: a guest orders on the phone, the ticket lands on the kitchen board. */
export function HeroStage() {
  const scenes = useScenes()
  const reduce = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const visible = useRef(true)
  const [state, setState] = useState({ scene: 0, step: reduce ? DONE : TYPE })
  // Typed characters live outside React state: only the composer line redraws per keystroke.
  const typed = useMemo(createCounter, [])
  const [tickets, setTickets] = useState<{ scene: number; at: number }[]>(reduce ? [{ scene: 0, at: Date.now() }] : [])

  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => (visible.current = e.isIntersecting), { threshold: 0.15 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (reduce) return
    let alive = true
    const wait = async (ms: number) => {
      await sleep(ms)
      while (alive && (!visible.current || document.hidden)) await sleep(300)
    }
    ;(async () => {
      for (let i = 0; alive; i = (i + 1) % scenes.length) {
        const s = scenes[i]
        const chars = [...s.user]
        typed.set(0)
        setState({ scene: i, step: TYPE })
        await wait(500)
        const per = Math.max(18, Math.min(42, 1500 / chars.length))
        for (let c = 1; c <= chars.length && alive; c++) {
          typed.set(c)
          await sleep(per)
        }
        const steps: [number, number][] = [
          [SENT, 350],
          [THINK, 950],
          [REPLY, 550],
          [CARD, 1300],
          [TAP, 650],
          [DONE, 3200],
        ]
        for (const [step, ms] of steps) {
          if (!alive) return
          setState({ scene: i, step })
          if (step === DONE && s.number) setTickets((t) => [{ scene: i, at: Date.now() }, ...t].slice(0, 2))
          await wait(ms)
        }
      }
    })()
    return () => {
      alive = false
    }
  }, [scenes, reduce, typed])

  const s = scenes[state.scene]
  const t = (k: Parameters<typeof translate>[1]) => translate(s.lang, k)

  return (
    <div ref={root} className="relative mx-auto flex w-full max-w-[38rem] items-start justify-center gap-5" aria-hidden>
      {/* Phone */}
      <div className="relative w-full max-w-[19.5rem] shrink-0">
        <div className="rounded-[2.9rem] bg-ink p-[0.6rem] shadow-[0_40px_80px_-40px_rgb(39_37_31/0.7),0_0_0_1px_rgb(39_37_31/0.9)]">
          <div className="relative flex h-[37rem] flex-col overflow-hidden rounded-[2.35rem] bg-cream">
            <span className="absolute left-1/2 top-2 z-10 h-[1.35rem] w-[5.2rem] -translate-x-1/2 rounded-full bg-ink" />
            <div className="flex h-9 shrink-0 items-end justify-between px-6 pb-0.5 text-[0.68rem] font-semibold">
              <span>12:30</span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-3.5 rounded-[3px] border border-ink/70" />
              </span>
            </div>
            {/* App header */}
            <div className="flex shrink-0 items-center gap-2 border-b border-line px-3.5 pb-2.5 pt-2">
              <span className="grid size-8 place-items-center rounded-[10px] bg-red text-gold">
                <BrandMark className="size-5" />
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate font-display text-[0.82rem] font-bold">McDonald’s</p>
                <p className="truncate text-[0.66rem] text-muted">
                  <b className="text-ink">{t('table')} 12</b> · Bangsar
                </p>
              </div>

            </div>

            {/* Conversation */}
            <div className="relative flex min-h-0 flex-1 flex-col justify-end gap-2.5 overflow-hidden px-3 pb-2.5">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={state.scene}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, y: -30, transition: { duration: 0.3 } }}
                  className="flex flex-col gap-2.5"
                >
                  {state.step >= SENT && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      className="ml-auto max-w-[85%] rounded-[1.1rem] rounded-br-md bg-ink px-3 py-2 text-[0.78rem] leading-snug text-cream"
                    >
                      {s.user}
                    </motion.div>
                  )}
                  {state.step >= THINK && (
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-red text-gold">
                        <BrandMark className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        {state.step === THINK ? (
                          <span className="inline-flex gap-1 rounded-full bg-paper px-3 py-2.5 ring-1 ring-line">
                            {[0, 1, 2].map((d) => (
                              <span key={d} className="size-1.5 animate-bob rounded-full bg-faint" style={{ animationDelay: `${d * 0.15}s` }} />
                            ))}
                          </span>
                        ) : (
                          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[0.78rem] leading-snug">
                            {s.reply}
                          </motion.p>
                        )}
                      </div>
                    </div>
                  )}
                  {state.step >= CARD && s.lines && <MiniReceipt scene={s} step={state.step} />}
                  {state.step >= CARD && s.cards && <MiniCards scene={s} step={state.step} />}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Tray + composer */}
            <div className="shrink-0 space-y-2 px-3 pb-4">
              <AnimatePresence>
                {s.cards && state.step >= DONE && (
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-center gap-2 rounded-2xl bg-ink p-1.5 pl-3 text-cream"
                  >
                    <div className="leading-tight">
                      <p className="text-[0.6rem] text-cream/60">{t('tray.item')}</p>
                      <Price value={unitPrice(meal(s.cards[0]))} className="text-[0.95rem]" />
                    </div>
                    <span className="ml-auto rounded-xl bg-red px-3 py-2 text-[0.7rem] font-bold">{t('tray.review')}</span>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="flex items-center gap-2 rounded-full border border-line bg-paper py-1 pl-3.5 pr-1">
                <TypedLine text={s.user} typing={state.step === TYPE} counter={typed} placeholder={t('composer.placeholder')} />
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-red text-white">
                  <ArrowUp className="size-3.5" strokeWidth={2.6} />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Kitchen board */}
      <div className="hidden w-[16.5rem] shrink-0 pt-16 sm:block lg:hidden xl:block">
        <div className="rounded-[1.4rem] bg-board p-2.5 text-white shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)]">
          <div className="flex items-center gap-2 px-1.5 pb-2.5 pt-1">
            <ChefHat className="size-4 text-gold" />
            <span className="text-[0.78rem] font-bold">Kitchen</span>
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-board-3 px-2 py-0.5 text-[0.62rem] font-bold">
              <span className="size-1.5 rounded-full bg-red" /> New
            </span>
          </div>
          <div className="relative space-y-2">
            <AnimatePresence initial={false}>
              {tickets.map((tk, i) => (
                <MiniTicket key={tk.at} scene={scenes[tk.scene]} fresh={i === 0} />
              ))}
            </AnimatePresence>
            {tickets.length === 0 && (
              <div className="grid h-[14rem] place-items-center rounded-xl border border-dashed border-board-line text-center text-[0.7rem] text-white/40">
                Waiting for orders…
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function MiniReceipt({ scene, step }: { scene: Scene; step: number }) {
  const lines = scene.lines!
  const sent = step >= DONE
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', damping: 26, stiffness: 300 }}
      className="ml-8 overflow-hidden rounded-[1.1rem] border border-line bg-paper shadow-card"
    >
      <ul className="divide-y divide-dashed divide-line px-3">
        {lines.map((l) => (
          <li key={l.id} className="flex gap-2 py-2">
            <FoodImage productId={l.productId} className="size-9 shrink-0 rounded-lg" plate={false} imgClassName="p-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[0.7rem] font-bold leading-tight">
                  {l.qty}× {lineTitle(l, scene.lang)}
                </p>
                <span className="shrink-0 text-[0.66rem] font-semibold tabular-nums">{(unitPrice(l) * l.qty).toFixed(2)}</span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-[0.6rem] leading-snug text-muted">{lineDetails(l, scene.lang).join(' · ')}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-2 bg-cream-2/70 px-3 py-2">
        <Price value={linesTotal(lines)} className="text-[0.95rem]" />
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[0.66rem] font-bold text-white transition-all duration-300',
            sent ? 'bg-green' : 'bg-red',
            step === TAP && 'scale-90 ring-4 ring-red/25',
          )}
        >
          {sent ? (
            <>
              <Check className="size-3" strokeWidth={3} /> {scene.number}
            </>
          ) : (
            translate(scene.lang, 'review.send')
          )}
        </span>
      </div>
    </motion.div>
  )
}

function MiniCards({ scene, step }: { scene: Scene; step: number }) {
  return (
    <div className="-mr-3 ml-8 flex gap-2 overflow-hidden">
      {scene.cards!.map((id, i) => {
        const p = getProduct(id)
        const added = i === 0 && step >= DONE
        return (
          <motion.div
            key={id}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.08 }}
            className="w-[7.4rem] shrink-0 overflow-hidden rounded-2xl border border-line bg-paper shadow-card"
          >
            <FoodImage productId={id} className="h-[4.6rem]" imgClassName="p-1.5" />
            <div className="px-2 pb-2 pt-1.5">
              <p className="line-clamp-1 text-[0.66rem] font-bold">{p.name}</p>
              <div className="mt-1 flex items-center justify-between">
                <Price value={unitPrice(meal(id))} className="text-[0.82rem]" />
                <span
                  className={cn(
                    'grid size-6 place-items-center rounded-full text-white transition-all duration-300',
                    added ? 'bg-green' : 'bg-red',
                    i === 0 && step === TAP && 'scale-75 ring-4 ring-red/25',
                  )}
                >
                  {added ? <Check className="size-3" strokeWidth={3} /> : <Plus className="size-3" strokeWidth={3} />}
                </span>
              </div>
            </div>
          </motion.div>
        )
      })}
    </div>
  )
}

const TONE = { remove: 'text-red font-bold', extra: 'text-green font-bold', swap: 'text-blue font-semibold', info: 'text-muted' }

function MiniTicket({ scene, fresh }: { scene: Scene; fresh: boolean }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -24, scale: 0.96 }}
      animate={{ opacity: fresh ? 1 : 0.55, y: 0, scale: fresh ? 1 : 0.97 }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
      transition={{ type: 'spring', damping: 28, stiffness: 280 }}
      className={cn('overflow-hidden rounded-xl bg-ticket text-ink', fresh && 'animate-flash')}
    >
      <div className="h-1 bg-red" />
      <div className="flex items-center gap-1.5 px-2.5 pb-1.5 pt-2">
        <span className="font-mono text-[1rem] font-extrabold leading-none">{scene.number}</span>
        <span className="rounded-md bg-ink px-1.5 py-0.5 text-[0.62rem] font-bold leading-none text-gold">T12</span>
        {scene.lang !== 'en' && <span className="rounded bg-cream-2 px-1 py-0.5 text-[0.55rem] font-bold">{LANG_META[scene.lang].short}</span>}
        <span className="ml-auto rounded bg-green-soft px-1.5 py-0.5 font-mono text-[0.62rem] font-bold text-green">0:04</span>
      </div>
      <ul className="border-t border-dashed border-line-2">
        {scene.lines!.map((l) => {
          const k = kitchenLine(l)
          return (
            <li key={l.id} className="flex gap-2 border-b border-dashed border-line-2 px-2.5 py-1.5 last:border-0">
              <span className="grid size-5 shrink-0 place-items-center rounded-md bg-ink font-mono text-[0.66rem] font-bold text-cream">{k.qty}</span>
              <div className="min-w-0 leading-tight">
                <p className="text-[0.7rem] font-bold">
                  {k.title} <span className="text-[0.52rem] font-extrabold tracking-wider text-ink-2">{k.badges.join(' · ')}</span>
                </p>
                {k.details.map((d, i) => (
                  <p key={i} className={cn('flex items-center gap-0.5 text-[0.58rem]', TONE[d.tone])}>
                    {d.tone === 'remove' ? <X aria-hidden className="size-2.5 shrink-0" strokeWidth={3} /> : d.tone === 'swap' ? <RefreshCw aria-hidden className="size-2 shrink-0" strokeWidth={3} /> : <span aria-hidden>·</span>}
                    {d.text}
                  </p>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
    </motion.div>
  )
}

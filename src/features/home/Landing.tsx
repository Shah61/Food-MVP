import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { motion, MotionConfig } from 'motion/react'
import QRCode from 'qrcode'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChefHat,
  Hand,
  Mic,
  MonitorPlay,
  PencilLine,
  Play,
  QrCode,
  ScanLine,
  Smartphone,
  Type,
  X,
} from 'lucide-react'
import { FoodImage, Price } from '@/components/ui/primitives'
import { getProduct } from '@/data/menu'
import { cn } from '@/lib/cn'
import { kitchenLine, linesTotal, unitPrice } from '@/lib/pricing'
import { buildLine } from '@/store/cart'
import { applyDocumentSettings } from '@/store/settings'
import { SCENARIOS } from '@/features/demo/scenarios'
import { HeroStage } from './HeroStage'
import { ProductMark, Wordmark } from './marks'

const TABLE = '12'
const linesTotalOf = (l: Parameters<typeof linesTotal>[0]) => linesTotal(l).toFixed(2)
const ease = [0.22, 1, 0.36, 1] as const

function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.7, ease, delay }}
    >
      {children}
    </motion.div>
  )
}

function Eyebrow({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <p className={cn('inline-flex items-center gap-2 text-[0.8rem] font-bold uppercase tracking-[0.16em]', dark ? 'text-gold' : 'text-red')}>
      <span className={cn('h-px w-6', dark ? 'bg-gold' : 'bg-red')} />
      {children}
    </p>
  )
}

function SectionHead({ eyebrow, title, lede, dark, center }: { eyebrow: string; title: ReactNode; lede?: ReactNode; dark?: boolean; center?: boolean }) {
  return (
    <Reveal className={cn('max-w-3xl', center && 'mx-auto text-center')}>
      <Eyebrow dark={dark}>{eyebrow}</Eyebrow>
      <h2 className="mt-4 font-display text-[clamp(2rem,4.6vw,3.4rem)] font-bold leading-[1.02] tracking-[-0.025em]">{title}</h2>
      {lede && <p className={cn('mt-5 text-[1.1rem] leading-relaxed', dark ? 'text-white/65' : 'text-ink-2', center && 'mx-auto max-w-2xl')}>{lede}</p>}
    </Reveal>
  )
}

const shell = 'mx-auto w-full max-w-[76rem] px-5 sm:px-8'

export function Landing() {
  useEffect(() => {
    applyDocumentSettings('en', 'normal')
    document.title = 'Order by Chat · Conversational ordering for restaurants'
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh overflow-x-clip bg-cream text-ink">
        <Nav />
        <Hero />
        <Proof />
        <Contrast />
        <HowItWorks />
        <Features />
        <Languages />
        <Kitchen />
        <Walkthroughs />
        <TryIt />
        <Developers />
        <Footer />
      </div>
    </MotionConfig>
  )
}

// ───────── Nav ─────────
function Nav() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  const links = [
    ['How it works', '#how'],
    ['Languages', '#languages'],
    ['Kitchen', '#kitchen'],
    ['Developers', '#developers'],
  ]
  return (
    <header className={cn('sticky top-0 z-40 border-b transition-colors duration-300', scrolled ? 'border-line bg-cream/95 backdrop-blur-sm' : 'border-transparent bg-cream')}>
      <nav className={cn(shell, 'flex h-16 items-center gap-6')}>
        <a href="#top" className="shrink-0" aria-label="Order by Chat, home">
          <Wordmark />
        </a>
        <div className="hidden items-center gap-1 lg:flex">
          {links.map(([label, href]) => (
            <a key={href} href={href} className="rounded-full px-3.5 py-2 text-[0.92rem] font-semibold text-ink-2 transition hover:bg-cream-2 hover:text-ink">
              {label}
            </a>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Link to="/kitchen" className="hidden rounded-full px-3.5 py-2 text-[0.92rem] font-semibold text-ink-2 transition hover:bg-cream-2 hover:text-ink md:inline-flex">
            Kitchen view
          </Link>
          <Link
            to="/demo"
            className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-ink px-4 text-[0.92rem] font-bold text-cream transition hover:bg-ink-2 sm:px-5"
          >
            <Play className="size-3.5 fill-current" />
            <span className="min-[360px]:hidden">Demo</span>
            <span className="max-[359px]:hidden">Live demo</span>
          </Link>
        </div>
      </nav>
    </header>
  )
}

// ───────── Hero ─────────
function Hero() {
  return (
    <section id="top" className={cn(shell, 'grid items-center gap-x-10 gap-y-14 pb-20 pt-12 sm:pt-16 lg:grid-cols-[1fr_auto] lg:pb-28 lg:pt-20')}>
      <div className="max-w-[40rem]">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }}>
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper py-1 pl-1 pr-3.5 text-[0.82rem] font-semibold text-ink-2">
            <span className="rounded-full bg-gold px-2 py-0.5 text-[0.72rem] font-bold text-ink">New</span>
            Conversational ordering at the table
          </span>
        </motion.div>
        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease, delay: 0.06 }}
          className="mt-6 font-display text-[clamp(2.7rem,7.4vw,5.4rem)] font-bold leading-[0.95] tracking-[-0.035em]"
        >
          Order the way you’d tell a <span className="marker">waiter.</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease, delay: 0.14 }}
          className="mt-7 max-w-[34rem] text-[1.15rem] leading-relaxed text-ink-2 sm:text-[1.22rem]"
        >
          Guests scan the table’s QR code and simply say what they want, in English, Bahasa Melayu, 中文 or தமிழ். An AI waiter shows the food, handles every change,
          and sends a clean ticket straight to the kitchen.
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease, delay: 0.22 }}
          className="mt-9 flex flex-wrap items-center gap-3"
        >
          <Link
            to="/demo"
            className="group inline-flex min-h-14 items-center justify-center gap-2.5 rounded-full bg-red px-6 text-[1.05rem] font-bold text-white shadow-[0_12px_24px_-12px_rgb(218_41_28/0.8)] transition hover:bg-red-dark max-sm:w-full"
          >
            <MonitorPlay className="size-5" /> Watch the live demo
            <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            to={`/table/${TABLE}`}
            className="inline-flex min-h-14 items-center justify-center gap-2.5 rounded-full border border-line-2 bg-paper px-6 text-[1.05rem] font-bold transition hover:border-ink/30 max-sm:w-full"
          >
            <Smartphone className="size-5" /> Order as a guest
          </Link>
        </motion.div>
        <motion.ul
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.4 }}
          className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-[0.92rem] font-semibold text-muted"
        >
          {['No app or sign-up', 'Voice or text', 'Tap-only friendly'].map((x) => (
            <li key={x} className="inline-flex items-center gap-1.5">
              <Check className="size-4 text-green" strokeWidth={3} /> {x}
            </li>
          ))}
        </motion.ul>
      </div>
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease, delay: 0.2 }}>
        <HeroStage />
      </motion.div>
    </section>
  )
}

// ───────── Proof strip ─────────
function Proof() {
  const stats = [
    ['1', 'sentence', 'is a whole order, with every change and swap'],
    ['4', 'languages', 'detected automatically, and mixed freely'],
    ['0', 'downloads', 'scan the table QR and start talking'],
    ['<1s', 'to the kitchen', 'orders, edits and cancels sync live'],
  ]
  return (
    <section className="border-y border-line bg-paper">
      <div className={cn(shell, 'grid grid-cols-2 lg:grid-cols-4')}>
        {stats.map(([big, unit, text], i) => (
          <Reveal
            key={unit}
            delay={i * 0.06}
            className={cn('px-1 py-8 sm:px-6 sm:py-10', i % 2 === 1 && 'border-l border-line pl-5', i >= 2 && 'border-t border-line lg:border-t-0', i === 2 && 'lg:border-l lg:pl-6')}
          >
            <p className="font-display text-[clamp(2.2rem,4vw,3rem)] font-bold leading-none tracking-tight">{big}</p>
            <p className="mt-2 font-display text-[1.05rem] font-semibold text-muted">{unit}</p>
            <p className="mt-2 max-w-[15rem] text-[0.95rem] leading-snug text-ink-2">{text}</p>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

// ───────── Contrast ─────────
function Contrast() {
  const steps = [
    'Open the “Chicken” category',
    'Choose Spicy Chicken McDeluxe',
    'Pick “Meal”, then a size',
    'Change the drink to Milo',
    'Customise: remove lettuce',
    'Add to cart',
    'Go back and repeat for burger two',
    'Open the cart and review',
  ]
  const lines = [
    buildLine({ productId: 'spicy-chicken-mcdeluxe', mode: 'meal', drinkId: 'iced-milo', modifiers: ['no-lettuce'], lineId: 'c1' }),
    buildLine({ productId: 'spicy-chicken-mcdeluxe', mode: 'meal', drinkId: 'iced-milo', lineId: 'c2' }),
  ]
  return (
    <section className={cn(shell, 'py-24 sm:py-32')}>
      <SectionHead
        eyebrow="Why conversation"
        title={
          <>
            Eight steps, <span className="text-muted">or one sentence.</span>
          </>
        }
        lede="Menus on screens make guests do the work: find the category, open the item, configure it, repeat. A waiter just listens. So does this."
      />
      <div className="mt-14 grid gap-5 lg:grid-cols-2">
        <Reveal className="rounded-[2rem] border border-line bg-paper p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <p className="font-display text-[1.25rem] font-bold">A typical self-order app</p>
            <span className="rounded-full bg-cream-2 px-3 py-1 text-[0.8rem] font-bold text-muted">8 steps</span>
          </div>
          <ol className="mt-6 space-y-2">
            {steps.map((s, i) => (
              <li key={s} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-[0.98rem] text-ink-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-cream-2 font-mono text-[0.8rem] font-bold text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1">{s}</span>
                <Hand className="size-4 shrink-0 text-faint" />
              </li>
            ))}
          </ol>
          <p className="mt-6 flex items-center gap-2 text-[0.92rem] font-semibold text-muted">
            <X className="size-4 text-red" strokeWidth={3} /> English only, and one wrong tap means starting the item again.
          </p>
        </Reveal>

        <Reveal delay={0.08} className="flex flex-col rounded-[2rem] bg-ink p-6 text-cream sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 font-display text-[1.25rem] font-bold">
              <ProductMark className="size-7 text-cream" /> Order by Chat
            </span>
            <span className="rounded-full bg-gold px-3 py-1 text-[0.8rem] font-bold text-ink">1 message</span>
          </div>
          <div className="mt-8 flex flex-1 flex-col justify-center gap-4">
            <div className="ml-auto max-w-[26rem] rounded-[1.4rem] rounded-br-md bg-cream px-5 py-4 text-[1.08rem] leading-snug text-ink">
              “Saya nak dua spicy chicken McDeluxe, satu tak nak sayur, air tukar Milo.”
            </div>
            <div className="max-w-[28rem] rounded-[1.4rem] bg-white/[0.07] p-4 ring-1 ring-white/10">
              <p className="flex items-center gap-2 text-[0.9rem] font-semibold text-white/75">
                <span className="grid size-5 place-items-center rounded-full bg-green text-white">
                  <Check className="size-3" strokeWidth={3.5} />
                </span>
                Understood in one go
              </p>
              <ul className="mt-3 space-y-2.5">
                {lines.map((l) => {
                  const k = kitchenLine(l)
                  return (
                    <li key={l.id} className="flex items-center gap-3">
                      <FoodImage productId={l.productId} className="size-11 shrink-0 rounded-xl bg-white/10" plate={false} imgClassName="p-0.5" />
                      <div className="min-w-0 flex-1 leading-tight">
                        <p className="font-semibold">Spicy Chicken McDeluxe Meal</p>
                        <p className="text-[0.85rem] text-white/60">
                          Iced Milo{k.details.some((d) => d.tone === 'remove') && <span className="font-bold text-gold"> · No lettuce</span>}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums text-white/85">{unitPrice(l).toFixed(2)}</span>
                    </li>
                  )
                })}
              </ul>
              <p className="mt-3 flex items-center justify-between gap-2 border-t border-dashed border-white/15 pt-3 text-[0.88rem]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white/75">
                  <ChefHat className="size-4 text-gold" /> Sent to the kitchen as A118
                </span>
                <span className="font-semibold tabular-nums text-white">RM{linesTotalOf(lines)}</span>
              </p>
            </div>
          </div>
          <p className="mt-8 flex items-center gap-2 text-[0.92rem] font-semibold text-white/60">
            <Check className="size-4 text-gold" strokeWidth={3} /> Any language. Change it later just by saying so.
          </p>
        </Reveal>
      </div>
    </section>
  )
}

// ───────── How it works ─────────
function HowItWorks() {
  const steps = [
    {
      icon: ScanLine,
      title: 'Scan the table’s QR code',
      text: 'The ordering page opens straight away, already knowing the table. No app to install, no account to create.',
      art: (
        <div className="flex items-center gap-3">
          <span className="grid size-16 place-items-center rounded-2xl bg-ink text-cream">
            <QrCode className="size-9" />
          </span>
          <div className="space-y-1.5">
            <span className="block h-2.5 w-24 rounded-full bg-line-2" />
            <span className="block h-2.5 w-16 rounded-full bg-line" />
            <span className="mt-1 inline-flex rounded-full bg-gold px-2 py-0.5 text-[0.72rem] font-bold">Table 12</span>
          </div>
        </div>
      ),
    },
    {
      icon: Mic,
      title: 'Say it your way',
      text: 'Type or speak. Ask for advice, set a budget, change your mind. Every reply comes with photos and big buttons to tap.',
      art: (
        <div className="space-y-2">
          <span className="ml-auto block w-fit rounded-2xl rounded-br-md bg-ink px-3 py-1.5 text-[0.85rem] text-cream">Something for my kids?</span>
          <span className="flex gap-1.5">
            {['hm-nuggets', 'hm-cheeseburger', 'sundae'].map((id) => (
              <FoodImage key={id} productId={id} className="size-12 rounded-xl" imgClassName="p-1" />
            ))}
          </span>
        </div>
      ),
    },
    {
      icon: ChefHat,
      title: 'The kitchen gets a clean ticket',
      text: 'Items, swaps and notes arrive colour-coded on the kitchen display. Every status change flows back to the guest’s phone.',
      art: (
        <div className="w-full max-w-[13rem] rounded-xl bg-ticket p-2.5 shadow-card ring-1 ring-line">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[0.95rem] font-extrabold">A118</span>
            <span className="rounded bg-ink px-1.5 text-[0.7rem] font-bold text-gold">T12</span>
            <span className="ml-auto rounded bg-blue-soft px-1.5 text-[0.7rem] font-bold text-blue">Preparing</span>
          </div>
          <p className="mt-1.5 text-[0.78rem] font-bold">2 × Spicy Chicken McDeluxe</p>
          <p className="text-[0.7rem] font-bold text-red">✕ NO LETTUCE (1)</p>
        </div>
      ),
    },
  ]
  return (
    <section id="how" className="scroll-mt-16 border-t border-line bg-cream-2/50 py-24 sm:py-32">
      <div className={shell}>
        <SectionHead eyebrow="How it works" title="Three steps, no learning curve." lede="If a guest can talk to a waiter, they can use this. That includes grandparents, tourists and anyone in a hurry." />
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {steps.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.08} className="flex flex-col rounded-[1.75rem] border border-line bg-paper p-6 sm:p-7">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[0.85rem] font-bold text-faint">0{i + 1}</span>
                <s.icon className="size-5 text-red" />
              </div>
              <div className="my-8 flex min-h-[6.5rem] items-center">{s.art}</div>
              <h3 className="font-display text-[1.35rem] font-bold leading-tight tracking-tight">{s.title}</h3>
              <p className="mt-2.5 text-[1rem] leading-relaxed text-ink-2">{s.text}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

// ───────── Feature bento ─────────
function Tile({ className, title, text, children, delay }: { className?: string; title: string; text: string; children: ReactNode; delay?: number }) {
  return (
    <Reveal delay={delay} className={cn('flex flex-col overflow-hidden rounded-[1.75rem] border border-line bg-paper', className)}>
      <div className="relative flex min-h-[13rem] flex-1 items-center justify-center bg-cream-2/40 p-6">{children}</div>
      <div className="border-t border-line p-6 sm:p-7">
        <h3 className="font-display text-[1.3rem] font-bold leading-tight tracking-tight">{title}</h3>
        <p className="mt-2 text-[1rem] leading-relaxed text-ink-2">{text}</p>
      </div>
    </Reveal>
  )
}

function Features() {
  const cards = ['spicy-chicken-mcdeluxe', 'big-mac', 'ayam-goreng']
  return (
    <section className={cn(shell, 'py-24 sm:py-32')}>
      <SectionHead
        eyebrow="Designed for real guests"
        title={
          <>
            An AI that simplifies, <span className="text-muted">instead of getting in the way.</span>
          </>
        }
      />
      <div className="mt-14 grid gap-5 lg:grid-cols-3">
        <Tile className="lg:col-span-2" title="It shows, not just tells" text="Answers arrive as real food photos with prices and an Add button. Tapping is always an option; typing never has to be.">
          <div className="flex w-full max-w-[34rem] gap-3">
            {cards.map((id, i) => (
              <div key={id} className={cn('min-w-0 flex-1 overflow-hidden rounded-2xl border border-line bg-paper shadow-card', i === 2 && 'max-sm:hidden')}>
                <FoodImage productId={id} className="h-28" imgClassName="p-2" />
                <div className="flex items-end justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-[0.88rem] font-bold">{getProduct(id).name}</p>
                    <Price value={unitPrice(buildLine({ productId: id, mode: 'meal' }))} className="text-[1rem]" />
                  </div>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-red text-white">
                    <PlusIcon />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Tile>
        <Tile delay={0.06} title="Change your mind, naturally" text="“Remove the fries.” “Make the second one large.” Every edit shows exactly what changed, with one-tap undo.">
          <div className="w-full max-w-[17rem] space-y-2.5">
            <span className="ml-auto block w-fit rounded-2xl rounded-br-md bg-ink px-3.5 py-2 text-[0.92rem] text-cream">Make the second burger large.</span>
            <div className="rounded-2xl border border-line bg-paper p-3 shadow-card">
              <p className="text-[0.85rem] font-bold">Spicy Chicken McDeluxe Meal</p>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.82rem]">
                <s className="text-faint">Medium</s>
                <ArrowRight className="size-3.5 text-muted" />
                <b className="text-amber">Large</b>
                <span className="ml-auto font-semibold text-muted">+RM1.50</span>
              </p>
            </div>
          </div>
        </Tile>
        <Tile delay={0.06} title="Comfortable for every age" text="Large type by default and one tap for even larger. Voice input in four languages, and buttons big enough for any thumb.">
          <div className="flex items-center gap-3">
            <span className="flex size-20 shrink-0 items-baseline justify-center rounded-3xl bg-ink pt-4 font-display text-[2.2rem] font-bold leading-none text-cream">
              A<span className="text-[1.5rem]">a</span>
            </span>
            <div className="space-y-2">
              {[
                [Type, 'Large text'],
                [Mic, 'Speak instead'],
                [Hand, 'Tap-only works'],
              ].map(([Icon, label]) => {
                const I = Icon as typeof Type
                return (
                  <span key={label as string} className="flex items-center gap-2 rounded-full bg-paper px-3 py-1.5 text-[0.88rem] font-semibold shadow-card ring-1 ring-line">
                    <I className="size-4 text-red" /> {label as string}
                  </span>
                )
              })}
            </div>
          </div>
        </Tile>
        <Tile
          className="lg:col-span-2"
          delay={0.1}
          title="Honest about the kitchen"
          text="Guests watch their order move from received to ready. Once cooking starts, the assistant says it’s too late to cancel and calls a crew member instead."
        >
          <div className="w-full max-w-[30rem] rounded-[1.4rem] bg-ink p-5 text-cream">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[1.6rem] font-bold text-gold">A118</span>
              <span className="text-[0.8rem] font-semibold text-white/55">About 6 min</span>
            </div>
            <div className="mt-4 grid grid-cols-4 gap-1.5">
              {['Received', 'Preparing', 'Ready', 'Served'].map((s, i) => (
                <div key={s}>
                  <span className={cn('block h-1.5 rounded-full', i < 2 ? 'bg-gold' : 'bg-white/15')} />
                  <span className={cn('mt-2 block truncate text-[0.75rem] font-semibold', i === 1 ? 'text-gold' : 'text-white/50')}>{s}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 rounded-xl bg-white/[0.07] px-3 py-2.5 text-[0.88rem] leading-snug text-white/80">
              “The kitchen has already started on A118, so I can’t cancel it. Shall I call a crew member?”
            </p>
          </div>
        </Tile>
      </div>
    </section>
  )
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

// ───────── Languages ─────────
function Languages() {
  const langs = [
    { native: 'English', code: 'EN', say: 'I’m hungry, what can I get for under RM20?', play: 'budget' },
    { native: 'Bahasa Melayu', code: 'MS', say: 'Saya nak dua spicy chicken McDeluxe, satu tak nak sayur, air tukar Milo.', play: 'manglish' },
    { native: '中文', code: 'ZH', say: '我要一个巨无霸套餐，饮料换美禄，还要一个苹果派', play: 'zh' },
    { native: 'தமிழ்', code: 'TA', say: 'எனக்கு இரண்டு ஸ்பைசி ஆயம் கோரெங் மீல் வேண்டும்', play: 'ta' },
  ]
  return (
    <section id="languages" className="scroll-mt-16 border-y border-line bg-paper py-24 sm:py-32">
      <div className={shell}>
        <SectionHead
          eyebrow="Multilingual"
          title={
            <>
              Speaks like Malaysia <span className="text-muted">actually speaks.</span>
            </>
          }
          lede="The language is detected from each message, and the whole interface follows. Manglish and mixed sentences are expected, not errors."
        />
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {langs.map((l, i) => (
            <Reveal key={l.code} delay={i * 0.06}>
              <Link
                to={`/demo?play=${l.play}`}
                className="group flex h-full flex-col rounded-[1.6rem] border border-line bg-cream p-5 transition hover:border-ink/25 hover:bg-cream-2/60"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-[1.35rem] font-bold">{l.native}</span>
                  <span className="rounded-full bg-paper px-2.5 py-1 text-[0.75rem] font-bold text-muted ring-1 ring-line">{l.code}</span>
                </div>
                <p className="mt-6 flex-1 rounded-2xl rounded-br-md bg-ink px-4 py-3 text-[1rem] leading-snug text-cream">{l.say}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-[0.9rem] font-bold text-red">
                  Play this conversation <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

// ───────── Kitchen ─────────
function Kitchen() {
  const a = kitchenLine(buildLine({ productId: 'big-mac', mode: 'meal', drinkId: 'iced-lemon-tea', modifiers: ['no-pickles'] }))
  const b = kitchenLine(buildLine({ productId: 'ayam-goreng', mode: 'meal', size: 'L', flavour: 'spicy' }))
  const TONE: Record<string, string> = { remove: 'font-bold text-red', extra: 'font-bold text-green', swap: 'font-semibold text-blue', info: 'text-muted' }
  const MARK: Record<string, string> = { remove: '✕', extra: '+', swap: '↻', info: '·' }
  const Row = ({ k }: { k: ReturnType<typeof kitchenLine> }) => (
    <li className="flex gap-3 border-t border-dashed border-line-2 px-4 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-ink font-mono text-[1.05rem] font-bold text-cream">{k.qty}</span>
      <div className="min-w-0">
        <p className="text-[1.02rem] font-bold leading-tight">
          {k.title}{' '}
          {k.badges.map((x) => (
            <span key={x} className="ml-1 inline-block rounded bg-ink/[0.07] px-1.5 align-middle text-[0.66rem] font-extrabold tracking-wider text-ink-2">
              {x}
            </span>
          ))}
        </p>
        {k.details.map((d, i) => (
          <p key={i} className={cn('text-[0.88rem]', TONE[d.tone])}>
            <span className="inline-block w-4 text-center">{MARK[d.tone]}</span>
            {d.text}
          </p>
        ))}
      </div>
    </li>
  )
  return (
    <section id="kitchen" className="scroll-mt-16 bg-board py-24 text-white sm:py-32">
      <div className={cn(shell, 'grid items-center gap-14 lg:grid-cols-[0.9fr_1.1fr]')}>
        <div>
          <SectionHead
            dark
            eyebrow="Kitchen display"
            title="Readable at a glance, in the middle of a rush."
            lede="No chatbot in the kitchen. Just big tickets, colour-coded changes and timers that turn amber, then red."
          />
          <Reveal delay={0.1}>
            <ul className="mt-8 space-y-3.5 text-[1.02rem] text-white/80">
              {[
                ['New → Preparing → Ready → Served', 'with one tap per step'],
                ['Removals in red, swaps in blue', 'so nothing gets missed'],
                ['MODIFIED and CANCELLED notices', 'that need a “Got it” from the crew'],
                ['All-day counts', 'of everything still to make'],
              ].map(([b, s]) => (
                <li key={b} className="flex gap-3">
                  <Check className="mt-1 size-4 shrink-0 text-gold" strokeWidth={3} />
                  <span>
                    <b className="font-semibold text-white">{b}</b> <span className="text-white/55">{s}</span>
                  </span>
                </li>
              ))}
            </ul>
            <Link to="/kitchen" className="mt-10 inline-flex min-h-12 items-center gap-2 rounded-full bg-gold px-5 font-bold text-ink transition hover:brightness-95">
              Open the kitchen display <ArrowUpRight className="size-4" />
            </Link>
          </Reveal>
        </div>

        <Reveal delay={0.08} className="grid gap-4 sm:grid-cols-2">
          <article className="overflow-hidden rounded-2xl bg-ticket text-ink shadow-[0_24px_50px_-28px_rgb(0_0_0/0.9)]">
            <div className="h-1.5 bg-red" />
            <header className="flex items-center gap-2 px-4 py-3">
              <span className="font-mono text-[1.4rem] font-extrabold leading-none">A121</span>
              <span className="rounded-lg bg-ink px-2 py-1 text-[0.95rem] font-bold leading-none text-gold">T7</span>
              <span className="ml-auto rounded-md bg-amber-soft px-2 py-1 font-mono text-[1rem] font-bold text-amber">6:40</span>
            </header>
            <ul>
              <Row k={a} />
            </ul>
            <div className="p-3">
              <span className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gold font-bold">
                <ChefHat className="size-4" /> Start
              </span>
            </div>
          </article>
          <article className="overflow-hidden rounded-2xl bg-ticket text-ink shadow-[0_24px_50px_-28px_rgb(0_0_0/0.9)] sm:mt-10">
            <div className="h-1.5 bg-blue" />
            <header className="flex items-center gap-2 px-4 py-3">
              <span className="font-mono text-[1.4rem] font-extrabold leading-none">A122</span>
              <span className="rounded-lg bg-ink px-2 py-1 text-[0.95rem] font-bold leading-none text-gold">T12</span>
              <span className="ml-auto rounded-md bg-green-soft px-2 py-1 font-mono text-[1rem] font-bold text-green">2:05</span>
            </header>
            <div className="stripes mx-3 mb-3 rounded-xl border-2 border-gold bg-gold-soft p-2.5">
              <p className="flex items-center gap-1.5 text-[0.78rem] font-extrabold uppercase tracking-wider text-amber">
                <PencilLine className="size-3.5" /> Modified by guest
              </p>
              <p className="mt-1 text-[0.9rem] font-semibold">+ 1 Coca-Cola</p>
            </div>
            <ul>
              <Row k={b} />
            </ul>
          </article>
        </Reveal>
      </div>
    </section>
  )
}

// ───────── Scripted walkthroughs ─────────
function Walkthroughs() {
  return (
    <section className={cn(shell, 'py-24 sm:py-32')}>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHead eyebrow="See it in action" title="Six walkthroughs, ready to present." lede="Each one types, speaks and taps through the real interface, with the kitchen display updating beside it." />
        <Reveal>
          <Link to="/demo" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-ink px-5 font-bold text-cream transition hover:bg-ink-2">
            Open the live demo <ArrowRight className="size-4" />
          </Link>
        </Reveal>
      </div>
      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SCENARIOS.map((s, i) => (
          <Reveal key={s.id} delay={(i % 3) * 0.06}>
            <Link to={`/demo?play=${s.id}`} className="group flex h-full flex-col rounded-[1.6rem] border border-line bg-paper p-6 transition hover:-translate-y-0.5 hover:border-ink/20 hover:shadow-card">
              <div className="flex items-center gap-3">
                <span className="grid h-8 min-w-11 place-items-center rounded-lg bg-gold px-2 text-[0.75rem] font-bold">{s.flag}</span>
                <h3 className="min-w-0 flex-1 font-display text-[1.18rem] font-bold leading-tight">{s.title}</h3>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-cream-2 transition group-hover:bg-red group-hover:text-white">
                  <Play className="size-3.5 fill-current" />
                </span>
              </div>
              <p className="mt-4 flex-1 text-[0.98rem] leading-relaxed text-ink-2">{s.blurb}</p>
              <div className="mt-5 flex flex-wrap gap-1.5">
                {s.shows.map((x) => (
                  <span key={x} className="rounded-full bg-cream-2 px-2.5 py-1 text-[0.78rem] font-semibold text-ink-2">
                    {x}
                  </span>
                ))}
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

// ───────── Try it ─────────
function TableQr({ url }: { url: string }) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#27251F', light: '#FFFDF9' } }).then(setSrc, () => setSrc(undefined))
  }, [url])
  return src ? <img src={src} alt={`QR code for ${url}`} className="size-full" /> : <div className="size-full animate-pulse rounded-xl bg-cream-2" />
}

function TryIt() {
  const url = `${window.location.origin}/table/${TABLE}`
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname)
  return (
    <section className="border-t border-line bg-cream-2/50 py-24 sm:py-32">
      <div className={cn(shell, 'grid items-center gap-12 lg:grid-cols-[1fr_auto]')}>
        <div>
          <SectionHead
            eyebrow="Try it yourself"
            title={
              <>
                Pull up a chair <span className="text-muted">at Table 12.</span>
              </>
            }
            lede="Scan the code with your phone, or open the guest view here. Put the kitchen display on a second screen to watch orders land in real time."
          />
          <Reveal delay={0.08} className="mt-9 flex flex-wrap gap-3">
            <Link to={`/table/${TABLE}`} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-red px-5 font-bold text-white transition hover:bg-red-dark">
              <Smartphone className="size-4" /> Open the guest view
            </Link>
            <Link to="/kitchen" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-line-2 bg-paper px-5 font-bold transition hover:border-ink/30">
              <ChefHat className="size-4" /> Open the kitchen display
            </Link>
          </Reveal>
        </div>
        <Reveal delay={0.1} className="mx-auto w-full max-w-[20rem]">
          <div className="rounded-[2rem] bg-paper p-6 shadow-float ring-1 ring-line">
            <div className="flex items-center justify-between">
              <span className="text-[0.75rem] font-bold uppercase tracking-[0.16em] text-muted">Scan to order</span>
              <span className="rounded-lg bg-ink px-2 py-1 font-display text-[0.9rem] font-bold leading-none text-gold">T{TABLE}</span>
            </div>
            <div className="mx-auto mt-5 aspect-square w-full max-w-[14rem] rounded-2xl bg-paper p-2 ring-1 ring-line">
              <TableQr url={url} />
            </div>
            <p className="mt-4 break-all text-center font-mono text-[0.78rem] text-muted">{url.replace(/^https?:\/\//, '')}</p>
            {isLocal && (
              <p className="mt-3 text-center text-[0.75rem] leading-snug text-faint">
                On this computer only. To scan from a phone, open this page via the network address the dev server prints.
              </p>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  )
}

// ───────── Developers ─────────
function Developers() {
  return (
    <section id="developers" className={cn(shell, 'scroll-mt-16 py-24 sm:py-32')}>
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div>
          <SectionHead
            eyebrow="For developers"
            title="Built to plug into Gemini."
            lede="The assistant speaks in tool calls, the same way Gemini function calling does. Today a local engine answers; switching to Gemini is configuration, not a rebuild."
          />
          <Reveal delay={0.08}>
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                ['11 tools', 'add, update, remove, show products, choices, review, status…'],
                ['Live context', 'menu, cart and order status go into every prompt'],
                ['Swappable services', 'local sync today, any backend tomorrow'],
                ['Same UI', 'every tool call renders the same interactive cards'],
              ].map(([b, s]) => (
                <li key={b} className="rounded-2xl border border-line bg-paper p-4">
                  <p className="font-bold">{b}</p>
                  <p className="mt-1 text-[0.92rem] leading-snug text-muted">{s}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
        <Reveal delay={0.1} className="min-w-0">
          <div className="overflow-hidden rounded-[1.6rem] bg-board text-[0.86rem] text-white/85 shadow-float">
            <div className="flex items-center gap-1.5 border-b border-board-line px-4 py-3">
              {['bg-red', 'bg-gold', 'bg-green'].map((c) => (
                <span key={c} className={cn('size-2.5 rounded-full opacity-80', c)} />
              ))}
              <span className="ml-3 font-mono text-[0.75rem] text-white/45">conversation.log</span>
            </div>
            <pre className="overflow-x-auto whitespace-pre-wrap break-words p-5 font-mono leading-relaxed max-sm:p-4 max-sm:text-[0.78rem]">
              <code>
                <span className="text-white/40">guest  </span>
                <span className="text-gold">“Make the second burger a large meal.”</span>
                {'\n\n'}
                <span className="text-white/40">model  </span>
                <span className="text-[#8ab4ff]">update_order_item</span>({'{'}
                {'\n         '}lineId: <span className="text-[#9fe0b4]">"l_8f2c"</span>,{'\n         '}units: <span className="text-[#ffb38a]">1</span>,
                {'\n         '}patch: {'{'} size: <span className="text-[#9fe0b4]">"L"</span> {'}'}
                {'\n       '}
                {'}'})
                {'\n\n'}
                <span className="text-white/40">screen </span>
                <span className="text-white">✓ Spicy Chicken McDeluxe Meal</span>
                {'\n         '}
                <span className="text-white/40 line-through">Medium</span> → <span className="text-gold">Large</span> <span className="text-white/45">+RM1.50</span>
              </code>
            </pre>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

// ───────── Footer ─────────
function Footer() {
  return (
    <footer className="border-t border-line bg-paper">
      <div className={cn(shell, 'py-12')}>
        <div className="flex flex-wrap items-start justify-between gap-8">
          <div className="max-w-sm">
            <Wordmark />
            <p className="mt-4 text-[0.95rem] leading-relaxed text-muted">Conversational ordering for dine-in restaurants. Scan, say it, and it’s on its way to the kitchen.</p>
          </div>
          <div className="flex flex-wrap gap-x-12 gap-y-6 text-[0.95rem]">
            <div className="space-y-2.5">
              <p className="text-[0.75rem] font-bold uppercase tracking-[0.16em] text-faint">Product</p>
              <Link to="/demo" className="block font-semibold text-ink-2 hover:text-ink">
                Live demo
              </Link>
              <Link to={`/table/${TABLE}`} className="block font-semibold text-ink-2 hover:text-ink">
                Guest view
              </Link>
              <Link to="/kitchen" className="block font-semibold text-ink-2 hover:text-ink">
                Kitchen display
              </Link>
            </div>
            <div className="space-y-2.5">
              <p className="text-[0.75rem] font-bold uppercase tracking-[0.16em] text-faint">On this page</p>
              <a href="#how" className="block font-semibold text-ink-2 hover:text-ink">
                How it works
              </a>
              <a href="#languages" className="block font-semibold text-ink-2 hover:text-ink">
                Languages
              </a>
              <a href="#developers" className="block font-semibold text-ink-2 hover:text-ink">
                Developers
              </a>
            </div>
          </div>
        </div>
        <p className="mt-12 border-t border-line pt-6 text-[0.82rem] leading-relaxed text-faint">
          Concept demonstration using a sample McDonald’s Malaysia menu. Not affiliated with or endorsed by McDonald’s. Names, photos and prices are for illustration
          only.
        </p>
      </div>
    </footer>
  )
}

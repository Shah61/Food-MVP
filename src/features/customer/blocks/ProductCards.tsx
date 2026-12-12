import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Check, Flame, Plus, SlidersHorizontal, Sparkles, Star } from 'lucide-react'
import type { AddItemArgs, UIBlock } from '@/ai/types'
import { getProduct } from '@/data/menu'
import type { LineMode, Product } from '@/data/types'
import { FoodImage, Price, Segmented, Stepper } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { unitPrice } from '@/lib/pricing'
import { buildLine, useCart } from '@/store/cart'
import { useSettings, useT } from '@/store/settings'
import { useUi } from '@/store/ui'
import { addFromUi } from '../cartActions'
import { HANDS_FREE } from '@/lib/mode'

type ProductsBlock = Extract<UIBlock, { type: 'products' }>

function presetFor(block: ProductsBlock, id: string): Partial<AddItemArgs> {
  const p = getProduct(id)
  const merged = { ...(block.preset ?? {}), ...(block.presets?.[id] ?? {}) }
  if (merged.mode === 'meal' && !p.meal) delete merged.mode
  if (merged.size && !p.sizes && merged.mode !== 'meal') delete merged.size
  return merged
}

function useInCart(productId: string) {
  return useCart((s) => s.lines.filter((l) => l.productId === productId).reduce((n, l) => n + l.qty, 0))
}

function Tags({ p }: { p: Product }) {
  const lang = useSettings((s) => s.lang)
  const t = useT()
  const tags: { icon: React.ReactNode; text: string; cls: string }[] = []
  if (p.wasPrice) tags.push({ icon: null, text: t('card.save', { amount: `RM${(p.wasPrice - p.price).toFixed(2)}` }), cls: 'bg-gold text-ink' })
  if (p.tags.includes('spicy') && p.category !== 'breakfast') tags.push({ icon: <Flame className="size-3.5" />, text: lang === 'zh' ? '辣' : lang === 'ms' ? 'Pedas' : lang === 'ta' ? 'காரம்' : 'Spicy', cls: 'bg-red text-white' })
  if (p.tags.includes('bestseller')) tags.push({ icon: <Star className="size-3.5 fill-current" />, text: lang === 'zh' ? '人气' : lang === 'ms' ? 'Laris' : lang === 'ta' ? 'பிரபலம்' : 'Popular', cls: 'bg-ink text-cream' })
  if (p.tags.includes('new')) tags.push({ icon: <Sparkles className="size-3.5" />, text: 'New', cls: 'bg-green text-white' })
  return (
    <div className="absolute left-2.5 top-2.5 z-[2] flex flex-wrap gap-1">
      {tags.slice(0, 2).map((tg) => (
        <span key={tg.text} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.72rem] font-bold', tg.cls)}>
          {tg.icon}
          {tg.text}
        </span>
      ))}
    </div>
  )
}

function InCartBadge({ productId }: { productId: string }) {
  const n = useInCart(productId)
  if (!n) return null
  return (
    <motion.span
      key={n}
      initial={{ scale: 0.4 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', damping: 12, stiffness: 400 }}
      className="absolute right-2.5 top-2.5 z-[2] inline-flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-full bg-green px-2 text-[0.8rem] font-bold text-white shadow-card"
      aria-label={`${n} in order`}
    >
      <Check className="size-3.5" strokeWidth={3} />
      {n}
    </motion.span>
  )
}

/** Shared add logic for cards: mode toggle + quantity + add button. */
function useCardState(productId: string, preset: Partial<AddItemArgs>) {
  const p = getProduct(productId)
  const [mode, setMode] = useState<LineMode>(p.meal?.only ? 'meal' : (preset.mode ?? 'alacarte'))
  const [qty, setQty] = useState(1)
  const [justAdded, setJustAdded] = useState(false)
  const args: AddItemArgs = { productId, ...preset, mode, quantity: qty }
  const price = unitPrice(buildLine({ ...args, quantity: 1 })) * qty
  const add = (from?: Element | null) => {
    addFromUi([args], from)
    setJustAdded(true)
    setQty(1)
    setTimeout(() => setJustAdded(false), 1400)
  }
  return { p, mode, setMode, qty, setQty, justAdded, price, add, args }
}

function AddButton({ onClick, price, qty, justAdded, disabled, compact }: { onClick: () => void; price: number; qty: number; justAdded: boolean; disabled?: boolean; compact?: boolean }) {
  const t = useT()
  return (
    <button
      type="button"
      data-add
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'relative flex min-h-12 flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-full px-4 font-bold text-white transition-[background,transform] active:scale-[0.97] disabled:bg-faint',
        justAdded ? 'bg-green' : 'bg-red hover:bg-red-dark',
        compact ? 'text-[0.95rem]' : 'text-[1rem]',
      )}
    >
      {justAdded ? (
        <motion.span initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="inline-flex items-center gap-1.5">
          <Check className="size-5" strokeWidth={3} /> {t('card.added')}
        </motion.span>
      ) : (
        compact ? (
          <span className="inline-flex items-center gap-2">
            <Plus className="size-5 shrink-0" strokeWidth={3} />
            <span className="flex flex-col items-start leading-none">
              <span>
                {t('card.add')}
                {qty > 1 ? ` ×${qty}` : ''}
              </span>
              <span className="mt-0.5 text-[0.8rem] font-semibold opacity-85">RM{price.toFixed(2)}</span>
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <Plus className="size-5" strokeWidth={3} />
            {t('card.add')}
            {qty > 1 ? ` ×${qty}` : ''}
            <span className="font-semibold opacity-85">· RM{price.toFixed(2)}</span>
          </span>
        )
      )}
    </button>
  )
}

function ModeToggle({ p, mode, setMode }: { p: Product; mode: LineMode; setMode: (m: LineMode) => void }) {
  const t = useT()
  if (!p.meal || p.meal.only) return null
  return (
    <Segmented
      value={mode}
      onChange={setMode}
      options={[
        { value: 'meal', label: <span>{t('card.meal')} <span className="block text-[0.72rem] font-medium opacity-70">RM{p.meal.price.toFixed(2)}</span></span> },
        { value: 'alacarte', label: <span>{t('card.alacarte')} <span className="block text-[0.72rem] font-medium opacity-70">RM{p.price.toFixed(2)}</span></span> },
      ]}
    />
  )
}

/** Hands-free card footer: prices to look at, no ordering controls. */
function ViewPrice({ p }: { p: Product }) {
  const t = useT()
  if (p.wasPrice) return null
  return (
    <div className="mt-auto flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <Price value={p.price} className="text-[1.25rem]" />
      {p.meal && !p.meal.only && (
        <span className="text-[0.85rem] text-muted">
          {t('card.meal')} RM{p.meal.price.toFixed(2)}
        </span>
      )}
    </div>
  )
}

/** Carousel card — the main recommendation unit. */
export function ProductCard({ productId, preset = {}, note, wide }: { productId: string; preset?: Partial<AddItemArgs>; note?: string; wide?: boolean }) {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const s = useCardState(productId, preset)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const openItem = useUi((u) => u.openItem)
  const { p } = s
  return (
    <article
      data-product={p.id}
      className={cn(
        'flex shrink-0 snap-start flex-col overflow-hidden rounded-[28px] border border-line bg-paper shadow-card',
        wide ? 'w-full' : 'w-[16rem]',
        p.soldOut && 'opacity-80',
      )}
    >
      <div className="relative">
        <FoodImage productId={p.id} className={wide ? 'h-[13rem]' : 'h-[10.5rem]'} imgClassName="p-3" imgRef={(el) => (imgRef.current = el)} />
        <Tags p={p} />
        <InCartBadge productId={p.id} />
        {!p.soldOut && !HANDS_FREE && (
          <button
            type="button"
            onClick={() => openItem({ productId: p.id, preset: { ...preset, mode: s.mode, quantity: s.qty } })}
            className="absolute bottom-2.5 right-2.5 z-[2] inline-flex min-h-10 items-center gap-1.5 rounded-full bg-paper/95 px-3 text-[0.82rem] font-semibold text-ink shadow-card ring-1 ring-line transition active:scale-95"
          >
            <SlidersHorizontal className="size-4" /> {t('card.customise')}
          </button>
        )}
        {p.soldOut && (
          <span className="absolute inset-x-0 bottom-3 z-[2] mx-auto w-fit rounded-full bg-ink px-3 py-1 text-[0.85rem] font-bold text-cream">{t('card.soldOut')}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-4 pt-3">
        <div>
          {note && <p className="mb-0.5 text-[0.78rem] font-bold uppercase tracking-wide text-red">{note}</p>}
          <h3 className="font-display text-[1.14rem] font-bold leading-tight tracking-tight">{p.name}</h3>
          {p.localName?.[lang] && <p className="text-[0.88rem] text-muted">{p.localName[lang]}</p>}
          <p className="mt-1 line-clamp-2 text-[0.88rem] leading-snug text-ink-2">{p.desc[lang]}</p>
          {p.bundle && (
            <ul className="mt-1.5 space-y-0.5 text-[0.82rem] text-ink-2">
              {p.bundle.map((b) => (
                <li key={b} className="flex gap-1.5"><span className="text-red">•</span>{b}</li>
              ))}
            </ul>
          )}
          {p.wasPrice && (
            <p className="mt-1.5 flex items-baseline gap-2">
              <Price value={p.price} className="text-[1.3rem] text-red" />
              <s className="text-[0.9rem] text-faint">RM{p.wasPrice.toFixed(2)}</s>
            </p>
          )}
        </div>
        {HANDS_FREE ? (
          <ViewPrice p={p} />
        ) : (
        <div className="mt-auto space-y-2.5">
          <ModeToggle p={p} mode={s.mode} setMode={s.setMode} />
          <div className="flex items-center gap-2">
            <Stepper value={s.qty} onChange={s.setQty} size="sm" />
            <AddButton onClick={() => s.add(imgRef.current)} price={s.price} qty={s.qty} justAdded={s.justAdded} disabled={p.soldOut} compact />
          </div>
        </div>
        )}
      </div>
    </article>
  )
}

/** Small grid tile — for drinks, desserts and browsing. */
export function CompactCard({ productId, preset = {} }: { productId: string; preset?: Partial<AddItemArgs> }) {
  const lang = useSettings((s) => s.lang)
  const t = useT()
  const p = getProduct(productId)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const openItem = useUi((u) => u.openItem)
  const [done, setDone] = useState(false)
  const args: AddItemArgs = { productId, ...preset }
  const price = unitPrice(buildLine({ ...args, quantity: 1 }))
  return (
    <div data-product={productId} className="relative flex flex-col overflow-hidden rounded-[22px] border border-line bg-paper shadow-card">
      <button type="button" onClick={() => openItem({ productId, preset })} className="flex flex-1 flex-col justify-start text-left" disabled={p.soldOut || HANDS_FREE}>
        <FoodImage productId={p.id} className="h-[7.2rem]" imgClassName="p-2" imgRef={(el) => (imgRef.current = el)} />
        <div className="px-3 pt-2">
          <p className="text-[0.95rem] font-bold leading-tight [overflow-wrap:anywhere]">{p.name}</p>
          {p.localName?.[lang] && <p className="truncate text-[0.8rem] text-muted">{p.localName[lang]}</p>}
          {preset.mode === 'meal' && !p.meal?.only && <p className="text-[0.78rem] font-semibold text-muted">{t('card.meal')}</p>}
        </div>
      </button>
      <InCartBadge productId={p.id} />
      <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-1.5 px-3 pb-3 pt-1.5">
        <Price value={price} className="text-[1.05rem]" />
        {p.soldOut ? (
          <span className="rounded-full bg-ink px-2 py-1 text-[0.72rem] font-bold text-cream">{t('card.soldOut')}</span>
        ) : HANDS_FREE ? null : (
          <button
            type="button"
            data-add
            aria-label={`${t('card.add')} ${p.name}`}
            onClick={() => {
              addFromUi([args], imgRef.current)
              setDone(true)
              setTimeout(() => setDone(false), 1200)
            }}
            className={cn(
              'ml-auto grid size-11 shrink-0 place-items-center rounded-full text-white shadow-card transition active:scale-90',
              done ? 'bg-green' : 'bg-red',
            )}
          >
            {done ? <Check className="size-5" strokeWidth={3} /> : <Plus className="size-5" strokeWidth={3} />}
          </button>
        )}
      </div>
    </div>
  )
}

export function ProductsView({ block }: { block: ProductsBlock }) {
  const ids = block.productIds
  if (block.layout === 'hero' || ids.length === 1) {
    return (
      <div className="space-y-3">
        {block.title && <BlockTitle>{block.title}</BlockTitle>}
        {ids.map((id) => (
          <ProductCard key={id} productId={id} preset={presetFor(block, id)} note={block.notes?.[id]} wide />
        ))}
      </div>
    )
  }
  if (block.layout === 'grid') {
    return (
      <div>
        {block.title && <BlockTitle>{block.title}</BlockTitle>}
        <div className="grid grid-cols-2 gap-2.5">
          {ids.map((id) => (
            <CompactCard key={id} productId={id} preset={presetFor(block, id)} />
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className="-mx-4">
      {block.title && <BlockTitle className="px-4">{block.title}</BlockTitle>}
      <div className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 pt-0.5">
        {ids.map((id) => (
          <ProductCard key={id} productId={id} preset={presetFor(block, id)} note={block.notes?.[id]} />
        ))}
        <div className="w-1 shrink-0" aria-hidden />
      </div>
    </div>
  )
}

export function BlockTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn('mb-2 text-[0.95rem] font-semibold text-ink-2', className)}>{children}</p>
}

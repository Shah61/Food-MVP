import { useState, type ReactNode } from 'react'
import { Minus, Plus, Trash } from 'lucide-react'
import { CATEGORIES, getProduct } from '@/data/menu'
import { CategoryIcon } from './CategoryIcon'
import { cn } from '@/lib/cn'
import { loadedImages } from '@/lib/images'

/** McDonald's-style arches mark (drawn, not the official logo file). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M3.5 20V10.5C3.5 6.6 5.2 4 7.6 4S11.7 6.6 11.7 10.5V20M11.7 10.5C11.7 6.6 13.6 4 16 4s4.5 2.6 4.5 6.5V20"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function WaiterAvatar({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-red text-gold shadow-[0_4px_10px_-4px_rgb(218_41_28/0.7)]',
        size === 'md' ? 'size-9' : 'size-7',
      )}
      aria-hidden
    >
      <BrandMark className={size === 'md' ? 'size-5' : 'size-4'} />
    </span>
  )
}

/** Product photo on a plate. White photo backgrounds blend into the plate. */
export function FoodImage({
  productId,
  className,
  plate = true,
  imgClassName,
  imgRef,
}: {
  productId: string
  className?: string
  plate?: boolean
  imgClassName?: string
  imgRef?: (el: HTMLImageElement | null) => void
}) {
  const p = getProduct(productId)
  // Track status per photo URL, so a recycled component never shows the last item's state.
  const [status, setStatus] = useState<{ src: string; state: 'loading' | 'ok' | 'error' }>(() => ({
    src: p.image,
    state: loadedImages.has(p.image) ? 'ok' : 'loading',
  }))
  const state = status.src === p.image ? status.state : loadedImages.has(p.image) ? 'ok' : 'loading'
  // Already-seen photos appear at once; only a first load gets the soft fade-in.
  const [instant] = useState(() => loadedImages.has(p.image))
  const icon = CATEGORIES.find((c) => c.id === p.category)?.icon
  // `cn` doesn't merge conflicting utilities, so only add defaults the caller didn't set.
  const positioned = /(^|\s)(absolute|fixed|sticky)(\s|$)/.test(className ?? '')
  const hasBg = /(^|\s)bg-/.test(className ?? '')
  return (
    <div className={cn('isolate overflow-hidden', !positioned && 'relative', !hasBg && 'bg-plate', className)}>
      {plate && <div className="absolute inset-[9%] -z-0 rounded-full bg-white shadow-plate" aria-hidden />}
      {state !== 'error' && (
        <img
          ref={imgRef}
          src={p.image}
          alt={p.name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={() => {
            loadedImages.add(p.image)
            if (state !== 'ok') setStatus({ src: p.image, state: 'ok' })
          }}
          onError={() => setStatus({ src: p.image, state: 'error' })}
          className={cn(
            'food-img relative z-[1] h-full w-full',
            !instant && 'transition-[opacity,transform] duration-500 ease-out',
            state === 'ok' ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
            p.soldOut && 'grayscale',
            imgClassName,
          )}
        />
      )}
      {state === 'loading' && <div className="absolute inset-[22%] z-[1] animate-pulse rounded-full bg-cream-2" aria-hidden />}
      {state === 'error' && (
        <div className="absolute inset-0 z-[1] grid place-items-center text-ink/25" role="img" aria-label={p.name}>
          <CategoryIcon icon={icon} className="size-[34%] max-h-14 max-w-14" strokeWidth={1.5} />
        </div>
      )}
    </div>
  )
}

export function Price({ value, className, small }: { value: number; className?: string; small?: boolean }) {
  const [ringgit, sen] = value.toFixed(2).split('.')
  return (
    <span className={cn('font-display font-bold tabular-nums tracking-tight', className)}>
      <span className={cn('mr-0.5 align-[0.18em] font-sans font-bold', small ? 'text-[0.62em]' : 'text-[0.58em]')}>RM</span>
      {ringgit}
      <span className="text-[0.7em]">.{sen}</span>
    </span>
  )
}

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 20,
  size = 'md',
  labels,
  onRemove,
}: {
  value: number
  onChange: (n: number) => void
  min?: number
  max?: number
  size?: 'sm' | 'md' | 'lg'
  labels?: { dec: string; inc: string; remove?: string }
  /** When set, the minus button turns into a delete button at the minimum. */
  onRemove?: () => void
}) {
  const btn = size === 'lg' ? 'size-12' : size === 'md' ? 'size-10' : 'size-9'
  const removing = !!onRemove && value <= min
  return (
    <div className={cn('inline-flex shrink-0 items-center rounded-full border border-line bg-paper p-1', size === 'lg' && 'p-1.5')}>
      <button
        type="button"
        aria-label={removing ? (labels?.remove ?? 'Remove') : (labels?.dec ?? 'Decrease')}
        onClick={() => (removing ? onRemove!() : onChange(Math.max(min, value - 1)))}
        disabled={!removing && value <= min}
        className={cn(
          btn,
          'grid place-items-center rounded-full transition active:scale-90 disabled:text-faint',
          removing ? 'text-red hover:bg-red-soft' : 'text-ink enabled:hover:bg-cream-2',
        )}
      >
        {removing ? <Trash className="size-[1.05rem]" strokeWidth={2.3} /> : <Minus className="size-[1.1rem]" strokeWidth={2.6} />}
      </button>
      <span className={cn('min-w-[2ch] text-center font-display font-bold tabular-nums', size === 'lg' ? 'text-[1.35rem]' : 'text-[1.05rem]')} aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        aria-label={labels?.inc ?? 'Increase'}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className={cn(btn, 'grid place-items-center rounded-full text-ink transition active:scale-90 disabled:text-faint enabled:hover:bg-cream-2')}
      >
        <Plus className="size-[1.1rem]" strokeWidth={2.6} />
      </button>
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div role="radiogroup" className={cn('grid gap-1 rounded-2xl bg-cream-2 p-1', className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'min-h-11 rounded-[0.8rem] px-2 py-1.5 text-[0.9rem] font-semibold leading-tight transition',
            o.value === value ? 'bg-paper text-ink shadow-card' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

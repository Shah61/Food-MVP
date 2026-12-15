import { useEffect, useRef, useState } from 'react'
import { useCatalogVersion } from '@/data/catalogSync'
import { CATEGORIES, productsIn } from '@/data/menu'
import type { CategoryId } from '@/data/types'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { cn } from '@/lib/cn'
import { useSettings } from '@/store/settings'
import { CompactCard } from './ProductCards'
import { ScrollRow } from '@/components/ui/ScrollRow'

/**
 * The whole menu inside the chat: every dish on sale, live from the database,
 * one category at a time. Shown when the guest asks for "the menu" / "everything".
 */
export function MenuView({ block }: { block: { category?: string } }) {
  useCatalogVersion()
  const lang = useSettings((s) => s.lang)
  const cats = CATEGORIES.filter((c) => productsIn(c.id).length > 0) // re-read on every live menu change
  const first = cats.find((c) => c.id === block.category)?.id ?? cats[0]?.id
  const [picked, setPicked] = useState<CategoryId | undefined>(first)
  const cat = cats.some((c) => c.id === picked) ? picked : first
  const active = useRef<HTMLButtonElement | null>(null)
  // Keep the open category's tab in view (e.g. when the AI opens the menu at Drinks).
  useEffect(() => {
    const el = active.current
    const row = el?.parentElement
    if (el && row) row.scrollTo({ left: el.offsetLeft - row.offsetLeft - 16, behavior: 'smooth' })
  }, [cat])
  if (!cat) return null
  const items = productsIn(cat)
  const total = cats.reduce((n, c) => n + productsIn(c.id).length, 0)

  return (
    <div data-menu-block className="-mx-4">
      <ScrollRow className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3" role="tablist" aria-label={`Menu, ${total} items`}>
        {cats.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={cat === c.id}
            ref={cat === c.id ? active : undefined}
            onClick={() => setPicked(c.id)}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[0.95rem] font-bold transition active:scale-95',
              cat === c.id ? 'bg-ink text-cream' : 'bg-paper text-ink ring-1 ring-line',
            )}
          >
            <CategoryIcon icon={c.icon} className="size-[18px]" />
            {c.label[lang]}
            <span className={cn('font-mono text-[0.8rem]', cat === c.id ? 'text-cream/60' : 'text-muted')}>{productsIn(c.id).length}</span>
          </button>
        ))}
      </ScrollRow>
      <div className="guest-product-grid grid grid-cols-2 gap-2.5 px-4" role="tabpanel">
        {items.map((p) => (
          <CompactCard key={p.id} productId={p.id} preset={p.meal && !p.meal.only && (cat === 'burgers' || cat === 'chicken') ? { mode: 'meal' } : {}} />
        ))}
      </div>
    </div>
  )
}

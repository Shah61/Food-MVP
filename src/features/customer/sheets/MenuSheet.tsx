import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { CATEGORIES, productsIn } from '@/data/menu'
import type { CategoryId } from '@/data/types'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { cn } from '@/lib/cn'
import { useSettings, useT } from '@/store/settings'
import { useUi } from '@/store/ui'
import { CompactCard } from '../blocks/ProductCards'
import { ScrollRow } from '@/components/ui/ScrollRow'

export function MenuSheet() {
  const t = useT()
  const lang = useSettings((s) => s.lang)
  const open = useUi((u) => u.sheet === 'menu')
  const close = useUi((u) => u.closeSheet)
  const [cat, setCat] = useState<CategoryId>('burgers')

  return (
    <Sheet open={open} onClose={close} closeLabel={t('close')} title={t('menu.title')} subtitle={t('menu.sub')} full>
      <div className="sticky top-0 z-10 border-b border-line bg-cream">
        <ScrollRow className="no-scrollbar flex gap-2 overflow-x-auto px-5 py-2.5" role="tablist">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={cat === c.id}
              onClick={() => setCat(c.id)}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[0.95rem] font-bold transition',
                cat === c.id ? 'bg-ink text-cream' : 'bg-paper text-ink ring-1 ring-line',
              )}
            >
              <CategoryIcon icon={c.icon} className="size-[18px]" />
              {c.label[lang]}
            </button>
          ))}
        </ScrollRow>
      </div>
      <div className="guest-menu-grid grid grid-cols-2 gap-2.5 p-5">
        {productsIn(cat).map((p) => (
          <CompactCard key={p.id} productId={p.id} preset={p.meal && !p.meal.only && (cat === 'burgers' || cat === 'chicken') ? { mode: 'meal' } : {}} />
        ))}
      </div>
    </Sheet>
  )
}

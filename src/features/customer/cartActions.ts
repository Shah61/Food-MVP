import { buzz } from '@/lib/id'
import type { AddItemArgs } from '@/ai/types'
import { getProduct } from '@/data/menu'
import { translate } from '@/i18n/strings'
import { lineTitle } from '@/lib/pricing'
import { useCart } from '@/store/cart'
import { useSettings } from '@/store/settings'
import { toast } from '@/store/toasts'

/** Flies a copy of the product photo into the order tray. */
export function flyToTray(from: Element | null | undefined, src: string) {
  if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const start = from.getBoundingClientRect()
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const target = ['desktop-tray-target', 'tray-target']
        .map((id) => document.getElementById(id))
        .find((el) => el && el.getClientRects().length > 0)
      if (!target) return
      const end = target.getBoundingClientRect()
      const size = Math.min(start.width, start.height, 140)
      const img = document.createElement('img')
      img.src = src
      img.referrerPolicy = 'no-referrer'
      Object.assign(img.style, {
        position: 'fixed',
        left: `${start.left + start.width / 2 - size / 2}px`,
        top: `${start.top + start.height / 2 - size / 2}px`,
        width: `${size}px`,
        height: `${size}px`,
        objectFit: 'contain',
        borderRadius: '50%',
        background: '#fff',
        boxShadow: '0 12px 30px -10px rgba(0,0,0,.45)',
        zIndex: '90',
        pointerEvents: 'none',
      })
      document.body.appendChild(img)
      const dx = end.left + end.width / 2 - (start.left + start.width / 2)
      const dy = end.top + end.height / 2 - (start.top + start.height / 2)
      img
        .animate(
          [
            { transform: 'translate(0,0) scale(1)', opacity: 1 },
            { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 90}px) scale(0.7)`, opacity: 1, offset: 0.45 },
            { transform: `translate(${dx}px, ${dy}px) scale(0.18)`, opacity: 0.3 },
          ],
          { duration: 700, easing: 'cubic-bezier(.55,0,.45,1)' },
        )
        .finished.finally(() => img.remove())
    }),
  )
}

/** Add from a tap (card, sheet, combo) with fly-in, haptic and an Undo toast. */
export function addFromUi(items: AddItemArgs[], from?: Element | null) {
  const cart = useCart.getState()
  const lang = useSettings.getState().lang
  const snap = cart.snapshot()
  const changes = items.map((a) => cart.add(a))
  buzz(12)
  const first = getProduct(items[0].productId)
  flyToTray(from, first.image)
  toast({
    tone: 'success',
    text: translate(lang, 'toast.added'),
    sub: changes.map((c) => `${c.qty}× ${lineTitle(c.line, lang)}`).join(', '),
    action: { label: translate(lang, 'toast.undo'), run: () => useCart.getState().restore(snap) },
  })
}

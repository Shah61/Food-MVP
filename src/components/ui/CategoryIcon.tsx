import { BadgePercent, Coffee, Croissant, CupSoda, Drumstick, EggFried, Fish, Hamburger, IceCreamCone, Pizza, Popcorn, Salad, Sandwich, Smile, Soup, UtensilsCrossed, type LucideIcon } from 'lucide-react'
import type { CategoryIconKey } from '@/data/types'

const ICONS: Record<CategoryIconKey, LucideIcon> = {
  general: UtensilsCrossed,
  deals: BadgePercent,
  burger: Hamburger,
  chicken: Drumstick,
  kids: Smile,
  breakfast: EggFried,
  sides: Popcorn,
  dessert: IceCreamCone,
  drink: CupSoda,
  coffee: Coffee,
  rice: Soup,
  salad: Salad,
  sandwich: Sandwich,
  pizza: Pizza,
  fish: Fish,
  bakery: Croissant,
}

/** A category's line icon. Unknown keys fall back to a plain knife-and-fork. */
export function CategoryIcon({ icon, className, strokeWidth = 2 }: { icon?: string; className?: string; strokeWidth?: number }) {
  const Icon = ICONS[icon as CategoryIconKey] ?? UtensilsCrossed
  return <Icon aria-hidden className={className} strokeWidth={strokeWidth} />
}

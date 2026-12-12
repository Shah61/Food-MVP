import type { Deal } from './types'

// This shop's deals as data. Meal deals are derived from each product's meal config
// (lib/deals.ts), so only bundles and mix & match are listed here.
// Not listed: "Rahmah" (Chicken Burger + Iced Lemon Tea S): no menu item matches its
// "Chicken Burger", so it can't be checked against an order.

export const DEALS: Deal[] = [
  {
    id: 'promo-spicy-duo',
    name: 'Spicy Duo',
    price: 29.9,
    image: 'promo-spicy-duo',
    slots: [{ pick: 2, from: ['spicy-chicken-mcdeluxe'], mode: 'meal', size: 'M' }],
  },
  {
    id: 'promo-family-box',
    name: 'Family Box',
    price: 45.9,
    image: 'promo-family-box',
    slots: [
      { pick: 2, from: ['ayam-goreng'] },
      { pick: 1, from: ['nuggets-9'] },
      { pick: 2, from: ['fries'], size: 'L' },
      { pick: 2, from: ['coke'], size: 'L' },
    ],
  },
  {
    id: 'mix-match-2',
    name: 'Mix & Match: any 2 burgers',
    price: 13,
    image: 'mcchicken',
    demo: true,
    slots: [{ pick: 2, from: ['mcchicken', 'filet-o-fish', 'double-cheeseburger', 'cheeseburger'] }],
  },
]

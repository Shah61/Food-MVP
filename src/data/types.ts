// Core domain types shared by the customer app, the AI layer and the kitchen.

export type Lang = 'en' | 'ms' | 'zh' | 'ta'
export const LANGS: Lang[] = ['en', 'ms', 'zh', 'ta']

export type Localized = Record<Lang, string>

export type CategoryId =
  | 'promos'
  | 'burgers'
  | 'chicken'
  | 'breakfast'
  | 'happy-meal'
  | 'sides'
  | 'desserts'
  | 'drinks'
  | 'mccafe'

export type Tag =
  | 'bestseller'
  | 'spicy'
  | 'kids'
  | 'value'
  | 'new'
  | 'beef'
  | 'chicken'
  | 'fish'
  | 'breakfast'
  | 'light'
  | 'sharing'
  | 'sweet'
  | 'local'

/** Option that changes how an item is made (no lettuce, extra cheese, less ice…). */
export interface Modifier {
  id: string
  label: Localized
  /** Short uppercase label shown to the kitchen. */
  kitchen: string
  price?: number
  kind: 'remove' | 'extra' | 'drink'
}

export interface MealConfig {
  /** Price of the Medium meal (burger + side + drink). */
  price: number
  /** Upcharge to go Large. Omit when the meal has no Large size. */
  largeUpcharge?: number
  drinkChoices: string[]
  sideChoices: string[]
  defaultDrink: string
  defaultSide: string
  /** The product can only be ordered as a meal (e.g. Happy Meal). */
  only?: boolean
  /** Word used for this kind of meal ("Meal", "Happy Meal", "Breakfast Meal"). */
  label?: string
}

export interface Product {
  id: string
  name: string
  /** Optional native-script name, shown as a subtitle in that language. */
  localName?: Partial<Record<Lang, string>>
  category: CategoryId
  image: string
  /** Ala carte price (or Medium for sized items). */
  price: number
  /** Sized items (fries, drinks). */
  sizes?: { M: number; L: number }
  meal?: MealConfig
  /** Flavour variants such as Regular / Spicy. */
  flavours?: { id: string; label: Localized }[]
  desc: Localized
  tags: Tag[]
  /** Modifier ids allowed on this product. */
  modifiers?: string[]
  /** Words customers use for this item in any language. Lowercase. */
  aliases: string[]
  kcal?: number
  soldOut?: boolean
  /** Contents of a promo bundle, for display. */
  bundle?: string[]
  /** Price before promo, to show savings. */
  wasPrice?: number
}

export interface Category {
  id: CategoryId
  label: Localized
  emoji: string
}

export type LineMode = 'alacarte' | 'meal'
export type Size = 'M' | 'L'

/** One line on the customer's order (a cart line or a submitted order line). */
export interface LineItem {
  id: string
  productId: string
  qty: number
  mode: LineMode
  /** Meal size, or size of a sized item (fries / drink). */
  size?: Size
  drinkId?: string
  sideId?: string
  flavour?: string
  modifiers: string[]
  note?: string
}

/**
 * A deal any vendor can describe in data: a price for a set of picks.
 * Fixed bundle: slots with one item each. Mix & match: { pick: 2, from: [...] }.
 * Meal: main + one side + one drink. Buy 1 free 1: { pick: 2, from: [X] } at X's price.
 */
export interface DealSlot {
  pick: number
  /** Product ids that can fill this slot. */
  from: string[]
  /** How the item must be ordered. Default 'alacarte'. */
  mode?: LineMode
  /** Required size for sized items or meals. Default: any. */
  size?: Size
  /** Extra charge when a given product fills the slot (premium drink in a meal). */
  upcharge?: Record<string, number>
}

export interface Deal {
  id: string
  name: string
  price: number
  slots: DealSlot[]
  /** Product id whose photo represents the deal. */
  image: string
  /** Made-up demo deal, not a real promotion. */
  demo?: boolean
}

/** A deal the guest said yes to, tied to the cart lines it covers. */
export interface AppliedDeal {
  dealId: string
  lineIds: string[]
}

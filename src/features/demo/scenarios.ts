import type { AddItemArgs } from '@/ai/types'
import type { Lang } from '@/data/types'
import type { OrderStatus } from '@/services/orderTypes'

/**
 * Scripted demo conversations. Each step is performed through the real UI
 * (typing into the composer, tapping real cards and buttons), so what the client
 * sees is exactly what a customer would get — no canned screenshots.
 */
export type Step =
  | { do: 'say'; text: string; voice?: boolean }
  /** Tap an option in the latest choices block, by index. */
  | { do: 'tap'; option: number }
  /** Tap "Add" on a product card in the latest reply. */
  | { do: 'add'; productId: string; fallback?: Partial<AddItemArgs> }
  | { do: 'review' }
  | { do: 'submit' }
  /** Move this table's latest order along in the kitchen. */
  | { do: 'kitchen'; status: OrderStatus }
  | { do: 'staffAck' }
  | { do: 'pause'; ms: number }

export interface Scenario {
  id: string
  title: string
  lang: Lang
  flag: string
  blurb: string
  shows: string[]
  steps: Step[]
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'budget',
    title: 'Hungry, under RM20',
    lang: 'en',
    flag: 'EN',
    blurb: 'A budget question becomes a visual shortlist. One tap to add, then a spoken tweak.',
    shows: ['Budget search', 'Tap-to-add cards', 'Change size & drink', 'Kitchen → Ready'],
    steps: [
      { do: 'say', text: "I'm hungry, what can I get for under RM20?" },
      { do: 'add', productId: 'spicy-chicken-mcdeluxe', fallback: { mode: 'meal' } },
      { do: 'say', text: 'Make it large, and change the drink to iced lemon tea', voice: true },
      { do: 'say', text: 'Add an apple pie too' },
      { do: 'say', text: "That's all" },
      { do: 'submit' },
      { do: 'pause', ms: 1800 },
      { do: 'kitchen', status: 'preparing' },
      { do: 'pause', ms: 2600 },
      { do: 'kitchen', status: 'ready' },
    ],
  },
  {
    id: 'manglish',
    title: 'Manglish, in one breath',
    lang: 'ms',
    flag: 'BM',
    blurb: 'The brief’s hardest sentence: quantities, a per-burger change and a drink swap — understood in one go.',
    shows: ['Auto-detects Malay', 'Per-item customisation', '“Second burger” edits', 'Fries clarification'],
    steps: [
      { do: 'say', text: 'Saya nak dua spicy chicken McDeluxe, satu tak nak sayur, air tukar Milo.', voice: true },
      { do: 'tap', option: 1 },
      { do: 'say', text: 'Make the second burger a large meal.' },
      { do: 'say', text: 'Tambah satu lagi Coke.' },
      { do: 'say', text: 'Remove the fries.' },
      { do: 'tap', option: 0 },
      { do: 'say', text: 'Berapa semua sekali?' },
      { do: 'submit' },
    ],
  },
  {
    id: 'kids',
    title: 'Family with kids',
    lang: 'en',
    flag: 'EN',
    blurb: 'Kid-friendly picks with toys, a drinks grid, and desserts added in plain words.',
    shows: ['Recommendations', 'Happy Meals', 'Drinks grid', 'Multiple items at once'],
    steps: [
      { do: 'say', text: 'Recommend something for my children.' },
      { do: 'add', productId: 'hm-nuggets' },
      { do: 'add', productId: 'hm-cheeseburger' },
      { do: 'say', text: 'What drinks do you have?' },
      { do: 'add', productId: 'iced-milo' },
      { do: 'say', text: 'Add an apple pie and a sundae for dessert' },
      { do: 'say', text: "That's all" },
      { do: 'submit' },
      { do: 'pause', ms: 1600 },
      { do: 'kitchen', status: 'preparing' },
    ],
  },
  {
    id: 'zh',
    title: '中文点餐',
    lang: 'zh',
    flag: '中文',
    blurb: 'Mandarin end to end: the interface switches language by itself.',
    shows: ['Auto-detects Chinese', 'Meal + drink swap', 'Upsize', 'UI follows language'],
    steps: [
      { do: 'say', text: '你好，有什么推荐？' },
      { do: 'say', text: '我要一个巨无霸套餐，饮料换美禄，还要一个苹果派', voice: true },
      { do: 'say', text: '改成大份' },
      { do: 'say', text: '就这些' },
      { do: 'submit' },
    ],
  },
  {
    id: 'ta',
    title: 'தமிழில் ஆர்டர்',
    lang: 'ta',
    flag: 'தமிழ்',
    blurb: 'Tamil with English food names mixed in, the way people actually speak.',
    shows: ['Auto-detects Tamil', 'Spicy recommendations', 'Quantities', 'Send to kitchen'],
    steps: [
      { do: 'say', text: 'வணக்கம்! காரமான உணவு என்ன இருக்கிறது?' },
      { do: 'say', text: 'எனக்கு இரண்டு ஸ்பைசி ஆயம் கோரெங் மீல் வேண்டும்', voice: true },
      { do: 'say', text: 'ஒரு கோக் சேர்க்கவும்' },
      { do: 'say', text: 'அவ்வளவுதான்' },
      { do: 'submit' },
    ],
  },
  {
    id: 'changes',
    title: 'Change of mind',
    lang: 'en',
    flag: 'EN',
    blurb: 'Sold-out item, an add-on after sending, then a cancel attempt once the kitchen has started.',
    shows: ['Sold-out alternative', 'Edit a sent order', 'Kitchen sees MODIFIED', 'Too late to cancel → staff'],
    steps: [
      { do: 'say', text: 'One Big Mac meal and a McFlurry please' },
      { do: 'tap', option: 0 },
      { do: 'say', text: "That's all" },
      { do: 'submit' },
      { do: 'pause', ms: 1400 },
      { do: 'say', text: 'Oh wait, add one more Coke' },
      { do: 'submit' },
      { do: 'pause', ms: 2200 },
      { do: 'kitchen', status: 'preparing' },
      { do: 'pause', ms: 1600 },
      { do: 'say', text: 'Actually, cancel my order' },
      { do: 'tap', option: 0 },
      { do: 'pause', ms: 2400 },
      { do: 'staffAck' },
    ],
  },
]

export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id)

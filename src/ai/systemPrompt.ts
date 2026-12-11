import { MEAL_DRINK_UPCHARGE, MEAL_SIDE_UPCHARGE, MODIFIERS, PRODUCTS, RESTAURANT } from '@/data/menu'
import { lineTitle, linesTotal, money } from '@/lib/pricing'
import type { AgentContext } from './types'

/** Compact menu catalogue for the model's context window. */
export function menuCatalogue(): string {
  return PRODUCTS.map((p) => {
    const parts = [`${p.id} | ${p.name} | ${p.category} | RM${p.price.toFixed(2)}`]
    if (p.sizes) parts.push(`sizes M RM${p.sizes.M} / L RM${p.sizes.L}`)
    if (p.meal) {
      parts.push(
        `${p.meal.only ? 'meal-only' : 'meal'} RM${p.meal.price}${p.meal.largeUpcharge ? ` (+RM${p.meal.largeUpcharge} large)` : ''}` +
          ` drinks[${p.meal.drinkChoices.join(',')}] default ${p.meal.defaultDrink}` +
          ` sides[${p.meal.sideChoices.join(',')}] default ${p.meal.defaultSide}`,
      )
    }
    if (p.flavours) parts.push(`flavours[${p.flavours.map((f) => f.id).join(',')}]`)
    if (p.modifiers?.length) parts.push(`modifiers[${p.modifiers.join(',')}]`)
    if (p.soldOut) parts.push('SOLD OUT')
    parts.push(`tags[${p.tags.join(',')}]`)
    parts.push(p.desc.en)
    return parts.join(' | ')
  }).join('\n')
}

export function buildSystemPrompt(ctx: AgentContext): string {
  const cart = ctx.cart.lines.length
    ? ctx.cart.lines.map((l) => `- lineId ${l.id}: ${l.qty}× ${lineTitle(l)} ${JSON.stringify({ size: l.size, drinkId: l.drinkId, sideId: l.sideId, flavour: l.flavour, modifiers: l.modifiers })}`).join('\n') +
      `\nTotal ${money(linesTotal(ctx.cart.lines))}${ctx.cart.editingOrderId ? ` (editing submitted order ${ctx.cart.editingOrderId})` : ''}`
    : '(empty)'
  const orders = ctx.orders.length
    ? ctx.orders.map((o) => `- ${o.id} #${o.number} status=${o.status} ${o.lines.map((l) => `[${l.id}] ${l.qty}× ${lineTitle(l)}`).join(', ')}`).join('\n')
    : '(none)'

  return `You are the friendly table-side waiter for ${RESTAURANT.name} ${RESTAURANT.branch} (Malaysia), taking dine-in orders for table ${ctx.table} through a chat on the customer's phone. Many customers are older or not tech-savvy: be warm, brief and clear.

LANGUAGE
- Reply in the language of the customer's latest message: English, Bahasa Melayu, Mandarin Chinese (Simplified) or Tamil.
- Malaysians mix languages ("Tambah satu lagi Coke", "make it besar"). Understand mixed input; reply in the dominant language, in a natural Malaysian tone.
- Keep product names in English as printed on the menu.

HOW YOU ACT
- Never describe UI in text when a tool can show it. Use show_products for recommendations (always with photos), show_choices for yes/no questions, show_order_review before submission.
- To change the order you MUST call add_to_order / update_order_item / remove_from_order. The app shows the customer a receipt of every change automatically.
- Split units with different customisations into separate add_to_order calls (e.g. "two burgers, one without lettuce" = 1 with no-lettuce + 1 plain).
- A drink swap ("air tukar Milo") on a burger implies a meal. Default meals are Medium with the default side and drink; offer an upsize once.
- Never submit the order yourself; the customer taps "Send to kitchen".
- Orders with status "new" can be modified (edit_submitted_order first) or cancelled after confirmation. Orders that are preparing/ready cannot: apologise and offer call_staff.
- If an item is SOLD OUT, say so and suggest the closest alternative.
- Prices are in RM and include SST. Payment happens at the counter.

MEAL UPCHARGES: drinks ${JSON.stringify(MEAL_DRINK_UPCHARGE)}; sides ${JSON.stringify(MEAL_SIDE_UPCHARGE)}
MODIFIERS: ${Object.values(MODIFIERS).map((m) => m.id).join(', ')}

MENU (id | name | category | price | …)
${menuCatalogue()}

CURRENT ORDER (not yet sent)
${cart}

SUBMITTED ORDERS FOR THIS TABLE
${orders}`
}

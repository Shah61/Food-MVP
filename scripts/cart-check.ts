// Quick checks of cart edits that the AI's tool calls rely on. Usage: npx tsx scripts/cart-check.ts
import { setCatalog } from '../src/data/menu'
import { SEED_CATALOG } from '../src/data/seedMenu'
import { useCart } from '../src/store/cart'

setCatalog(SEED_CATALOG)
let failed = 0
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
  if (!ok) failed++
}
const total = (id: string) => useCart.getState().lines.filter((l) => l.productId === id).reduce((n, l) => n + l.qty, 0)

const cart = useCart.getState()
cart.clear()
cart.add({ productId: 'mcchicken', quantity: 2, mode: 'alacarte' })
const line = useCart.getState().lines[0]
// The model sometimes sends units with a new quantity ("改成一个" → units: 1, quantity: 1).
useCart.getState().update(line.id, { quantity: 1 }, 1)
check('“only one” with units: 1 leaves exactly 1', total('mcchicken') === 1 && useCart.getState().lines.length === 1)

useCart.getState().update(useCart.getState().lines[0].id, { quantity: 3 })
check('“make it 3” sets the line to 3', total('mcchicken') === 3)

useCart.getState().update(useCart.getState().lines[0].id, { mode: 'meal', size: 'L' }, 1)
check('“make one of them a large meal” splits off exactly one unit', total('mcchicken') === 3 && useCart.getState().lines.length === 2)

process.exit(failed ? 1 : 0)

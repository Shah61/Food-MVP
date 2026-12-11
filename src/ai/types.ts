import type { Lang, LineItem, LineMode, Size } from '@/data/types'
import type { Order } from '@/services/orderTypes'

/**
 * The contract between the UI and any ordering "brain".
 *
 * An agent never touches UI state directly. It returns text plus a list of
 * tool calls; the orchestrator (src/store/chat.ts) executes them against the
 * cart / order service and renders the matching UI blocks. This mirrors
 * Gemini function calling 1:1, so the mock agent can be swapped for Gemini
 * without touching any component.
 */

export interface AddItemArgs {
  productId: string
  quantity?: number
  mode?: LineMode
  size?: Size
  drinkId?: string
  sideId?: string
  flavour?: string
  modifiers?: string[]
  note?: string
  /** Optional client-chosen id so later calls (e.g. an "Upsize?" button) can refer to the new line. */
  lineId?: string
}

export interface LinePatch {
  mode?: LineMode
  size?: Size
  drinkId?: string
  sideId?: string
  flavour?: string
  addModifiers?: string[]
  removeModifiers?: string[]
  quantity?: number
  note?: string
}

export interface ComboSuggestion {
  id: string
  title: string
  items: AddItemArgs[]
  total: number
  tag?: string
}

export interface ChoiceOption {
  id: string
  label: string
  tone?: 'primary' | 'neutral' | 'danger'
  /** Tool calls executed when tapped — deterministic, no extra model round-trip. */
  actions?: ToolCall[]
  /** Assistant reply shown after the actions run. */
  reply?: string
  /** Alternatively, send this text as if the customer typed it. */
  say?: string
  /** Treat as the "no / decline" answer when the customer types "no". */
  decline?: boolean
}

export type ProductLayout = 'carousel' | 'grid' | 'hero'

export type ToolCall =
  | { name: 'add_to_order'; args: AddItemArgs }
  | { name: 'update_order_item'; args: { lineId: string; units?: number; patch: LinePatch } }
  | { name: 'remove_from_order'; args: { lineId: string; quantity?: number } }
  | { name: 'clear_order'; args: Record<string, never> }
  | {
      name: 'show_products'
      args: {
        productIds: string[]
        layout?: ProductLayout
        preset?: Partial<AddItemArgs>
        presets?: Record<string, Partial<AddItemArgs>>
        notes?: Record<string, string>
        title?: string
      }
    }
  | { name: 'show_combos'; args: { combos: ComboSuggestion[]; title?: string } }
  | { name: 'show_choices'; args: { options: ChoiceOption[] } }
  | { name: 'show_order_review'; args: Record<string, never> }
  | { name: 'show_order_status'; args: { orderId?: string } }
  | { name: 'submit_order'; args: Record<string, never> }
  | { name: 'edit_submitted_order'; args: { orderId: string } }
  | { name: 'cancel_submitted_order'; args: { orderId: string } }
  | { name: 'call_staff'; args: { reason?: string } }
  | { name: 'select_option'; args: { optionId: string } }

export interface OrderChange {
  kind: 'added' | 'removed' | 'changed'
  line: LineItem
  before?: LineItem
  /** Units affected. */
  qty: number
}

export type UIBlock =
  | {
      type: 'products'
      productIds: string[]
      layout: ProductLayout
      preset?: Partial<AddItemArgs>
      presets?: Record<string, Partial<AddItemArgs>>
      notes?: Record<string, string>
      title?: string
    }
  | { type: 'combos'; combos: ComboSuggestion[]; title?: string }
  | { type: 'changes'; changes: OrderChange[]; total: number; count: number; editingOrderId?: string }
  | { type: 'choices'; options: ChoiceOption[]; selected?: string }
  | { type: 'review'; submittedOrderId?: string }
  | { type: 'tracker'; orderId: string }
  | { type: 'statusUpdate'; orderId: string; status: string }
  | { type: 'staff'; callId: string }
  | { type: 'error'; retryText?: string; retrySubmit?: boolean }

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'event'
  text: string
  lang?: Lang
  blocks: UIBlock[]
  at: number
  source?: 'voice' | 'text' | 'tap'
  /** Quick replies offered after this message. */
  suggestions?: Suggestion[]
}

export interface Suggestion {
  label: string
  say: string
}

export interface AgentContext {
  /** Language the screen is currently in. */
  lang: Lang
  table: string
  cart: { lines: LineItem[]; editingOrderId?: string; total: number }
  /** This customer's submitted orders, newest first. */
  orders: Order[]
  /** Recent conversation, oldest first. */
  history: ChatMessage[]
  /** Unanswered choice buttons on the latest assistant message. */
  pendingChoices?: ChoiceOption[]
  now: number
}

export interface AgentInput {
  text: string
}

export interface AgentReply {
  /** Language the agent replied in (detected from the customer). */
  lang: Lang
  text: string
  toolCalls: ToolCall[]
  suggestions?: Suggestion[]
}

export interface OrderingAgent {
  readonly name: string
  respond(input: AgentInput, ctx: AgentContext): Promise<AgentReply>
}

# Order by Chat — conversational ordering MVP

A frontend proof of concept: guests scan a table QR code and order by talking to an AI waiter in English, Bahasa Melayu, 中文 or தமிழ் (or a mix). There is no language picker and nothing to set up: the guest simply writes, and the AI replies in the same language while the screen follows. The assistant replies with real food photos, prices and one-tap buttons, keeps a live order, and sends it to a kitchen display. The kitchen's status changes flow back to the guest's phone.

Sample restaurant: McDonald's Malaysia (menu names, photos and RM prices for illustration only).

> Frontend first. By default the AI is a local, rule-based stand-in that uses the same "tool call" protocol as a real model, so it needs no key or internet connection. To switch on a real model, see **Real LLM (OpenRouter)** below. There's no order backend or real payment yet.

## Run it

```bash
npm install
npm run dev
```

Open the printed URL (port **5188**).

| Route | What it is |
| --- | --- |
| `/` | Product home page: animated hero, how it works, languages, kitchen, walkthroughs, table QR cards |
| `/tables` | Table 12 and 18 QR cards, editable demo address, SVG downloads, and print layout |
| `/demo` | **Live demo** for clients: the guest's phone and a simplified kitchen display side by side, joined by a line that orders travel along (a Guest's phone / Kitchen switch on phones). `/demo?play=<id>` starts an example automatically (`budget`, `manglish`, `kids`, `zh`, `ta`, `changes`) |
| `/table/12` | Guest ordering screen (any table number works, e.g. `/table/7`). Phone-first; on laptops and desktops it fills the window, with the live order beside the chat. Add `?demo=1` for a slim presenter bar with the scripted examples |
| `/kitchen` | Full kitchen display for real service: sound alerts, crew calls, history, the oldest open order and "all day" totals (works on a tablet or a second monitor) |

The guest and kitchen screens sync in real time across tabs and windows in the same browser (localStorage + BroadcastChannel). To scan the QR from a real phone, open the home page using your computer's network address (Vite prints it), with both devices on the same Wi-Fi. Cross-device sync needs a real backend; see below.

Other scripts: `npm run build`, `npm run typecheck`, and `npm run test:agent` (runs ~30 utterances through the mock agent and prints the tool calls and resulting cart).

## Presenting

The demo page tells one story: a guest talks to the AI, confirms, and the kitchen receives it. It is laid out for 1280×800 up to 1920×1080; the phone scales up on larger screens so it stays readable from across a room.

1. Open `/demo` full-screen, or click any walkthrough on the home page.
2. **Play an example** plays a real conversation on the phone. It types, taps and sends through the real interface, and you can take over at any point:
   - **Lunch under RM20** (English): a budget question becomes a photo shortlist, tap to add, "make it large and change the drink", kitchen → Ready.
   - **Two burgers, one sentence** (Manglish): *"Saya nak dua spicy chicken McDeluxe, satu tak nak sayur, air tukar Milo."* plus "second burger large", "Tambah satu lagi Coke", "Remove the fries".
   - **Something for the kids**: Happy Meals with toys, drinks and dessert in plain words.
   - **Ordering in Mandarin** / **Ordering in Tamil**: detected automatically; the guest's screen follows their language.
   - **A change of mind**: a sold-out alternative, an add-on after sending (the ticket shows **Updated by guest**), then a cancel refused once cooking has started, which becomes a crew call.
3. What the audience sees: on confirm, the order summary folds into "Sent to the kitchen · A107", a chip with the order number travels along the line, and the ticket lands in **New**. Each kitchen tap sends the new status back to the phone. A crew call arrives as a red banner on the kitchen, and "Crew on the way" travels back when someone answers it.
4. The demo kitchen is deliberately simple: order and table, items and quantities, the customisations that matter in bold, the status and one next action. Everything else lives on the full `/kitchen` display.
5. **Start over** clears the phone and the demo kitchen. **Table 12 / 18** switches the guest's table. The **⋯** menu opens the standalone guest and kitchen screens, the table QR codes, and the error states (**Make the next AI reply fail**, **Make the next order fail to send**).

## Architecture

```
src/
  ai/
    types.ts            ToolCall + UIBlock protocol (the contract between AI and UI)
    tools.ts            Gemini function declarations for the same tools
    systemPrompt.ts     Prompt builder: persona, language rules, live menu, cart, orders
    gemini/geminiAgent  Gemini adapter (inactive until configured)
    mock/               Rule-based multilingual agent used for the MVP
    copy.ts             Reply templates in 4 languages
  store/
    chat.ts             Orchestrator: runs the agent, executes tool calls, renders blocks
    cart.ts orders.ts settings.ts ui.ts toasts.ts
  services/
    orderTypes.ts       OrderService interface
    localOrderService   localStorage + BroadcastChannel implementation
  features/
    customer/           Guest app: conversation, product cards, sheets, order tray
    kitchen/            Kitchen display
    home/               Product home page and its animated hero
    demo/               Split-screen presenter, scripted scenarios
  data/menu.ts          Menu, meal rules, modifiers, upcharges, aliases (EN/BM/中文/தமிழ்)
  i18n/strings.ts       UI strings in 4 languages
```

**How a message flows:** `chat.send()` → `agent.respond(text, context)` → `{ text, lang, toolCalls[] }` → the orchestrator applies `add_to_order`, `update_order_item`, `remove_from_order`, `submit`/`cancel` and so on to the cart or order service, and renders `show_products`, `show_choices` and `show_order_review` as interactive blocks. The UI never depends on which agent produced the calls.

## Real LLM (OpenRouter)

The guest chat can run on a real model through OpenRouter (default `deepseek/deepseek-v4.1-flash`). The key stays on the server: the browser only talks to `/api/agent`.

1. `cp .env.example .env.local`, then paste your key after `OPENROUTER_API_KEY=`.
2. In the OpenRouter dashboard, set a **credit limit on the key**. That is the hard cost ceiling.
3. Restart `npm run dev`. Each AI reply shows its tokens (↑ input, ↓ output) and cost under the message.
4. `npm run test:llm` sends 12 test messages in EN / BM / 中文 / தமிழ் and prints replies, tool calls and cost (about $0.01 a run).
5. Open `http://localhost:5188/table/1?test=all` to run 37 guest conversations through the real guest screen (typing, item buttons, Yes/No, payment) in EN / BM / 中文 / தமிழ் / mixed. A panel shows pass/fail, tokens and cost (about $0.02 a run). `?test=1` opens the panel without starting; `?test=en-pay,bm-kids` runs only those cases. Cases live in `src/features/test/cases.ts`.

In this mode the AI does the ordering: cards are photos and prices only, there is no manual menu or cart editing. When the guest seems done the AI shows the order with Yes / No (the guest can also type, e.g. "wait"). Yes opens a mock payment card (DuitNow QR / card / e-wallet, nothing charged). The kitchen only gets the order after payment, marked PAID.

Never assume: if the guest didn't say meal or ala carte, side and drink, size, or flavour, the AI calls `ask_item` and buttons with real prices appear (meal → side/drink chains without another AI call). The server only accepts a meal/size/flavour the guest actually typed (`saidWords`, checked against their messages; a flavour may match its menu label in any language), and turns an unbacked add into a question. After each change "Is that all?" buttons appear: That's all opens the summary, Add more opens the message box.

Food only: the AI has no crew-call tool. Off-topic messages get one polite line; refunds and allergies go to the counter.

Guest session: kept in the browser tab. Refresh keeps the chat and cart; closing the tab, scanning the QR again or another table starts a new guest. Other phones always get their own session.

Deals: the AI adds exactly what the guest asks for. Deals live as data (`src/data/deals.ts`; meal deals come from each product's meal config), and the generic engine in `src/lib/deals.ts` checks whether a deal covers the same items for less. The AI offers a checked deal with `offer_deal`; a card shows the real saving with Yes / No, and nothing changes without the guest's yes (tap, or typed yes via `accept_deal`). Declined deals aren't offered again. If the AI forgets to offer a deal that fits, the server adds the card anyway (and the app does the same after button taps, which skip the AI). Accepted deals show on the summary ("You save RMx") and on the kitchen ticket. "Mix & Match" is a made-up demo deal; "Rahmah" isn't checked because its "Chicken Burger" matches no menu item.

Guards in `server/agent.ts`: reasoning off, 600 output tokens max, 500-character messages, last 80 messages of history, 30 messages per guest session, 120 requests per IP per 10 minutes (in-memory, resets on restart), OpenRouter providers capped at $0.15 / $0.60 per million tokens, and only fp8/fp16/bf16 providers (the cheaper 4-bit copies dropped drink swaps and removals in testing).

Each guest message may take up to 4 model calls (`AGENT_MAX_STEPS`): the server checks every tool call against the menu, tells the model the result, and lets it continue until it replies. DeepSeek usually finishes in 1 call. To use GPT-6 Luna instead, set `OPENROUTER_MODEL=openai/gpt-6-luna` and `OPENROUTER_QUANTIZATIONS=any` (its providers report "unknown" quantization); it typically takes 2 calls, 4 for multi-item orders.

In this mode the kitchen starts with no sample tickets, and the AI sends the order to the kitchen itself once the guest confirms the order review.

On Vercel, add `VITE_AI_PROVIDER=openrouter` and `OPENROUTER_API_KEY` under Project → Settings → Environment Variables.

## Switching to Gemini

1. Deploy a small server endpoint that forwards the request body to `https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` with your API key. Keep the key server-side.
2. Create `.env.local`:
   ```
   VITE_AI_PROVIDER=gemini
   VITE_AGENT_ENDPOINT=https://your-server.example.com/agent
   VITE_GEMINI_MODEL=gemini-2.5-flash
   ```
3. Restart. `GeminiAgent` sends the system prompt (menu + live cart + orders), recent history and `TOOL_DECLARATIONS`, then maps Gemini's `functionCall` parts onto the same `ToolCall` union. No component changes are needed.

Recommended next steps: stream replies; validate tool arguments server-side against the menu; and replace `LocalOrderService` with a real backend (REST + WebSocket, Firestore or Supabase) by implementing `OrderService`.

## Accessibility notes

- Base text is 17px, with a one-tap **Large text** mode (20px). Every size is in rem, so everything scales.
- Touch targets are at least 44px, with strong gold focus outlines for keyboard users.
- Every step can be done by tapping. Typing is optional. The AI's suggested replies sit under its latest message, and a tapped answer becomes the guest's own message.
- Reduced-motion users get no fly-to-tray or pulse animations, and the home page hero shows a still frame.
- Layouts are checked from 320px phones to 1920px displays, in both text sizes. The header, order bar and kitchen tickets use container queries, so they adapt to Large text as well as screen width.

## Mobile and performance

- An inline loading screen paints before any JavaScript arrives. Libraries ship as separate cached files, and the home page quietly fetches the demo and kitchen screens once idle.
- The most-ordered food photos preload while the guest reads the welcome screen (skipped on data-saver). A photo that has loaded once never fades in again.
- On iPhone the app follows the visible area, so the keyboard never pushes the header off screen, and the latest message stays in view when the keyboard opens. The header and notifications respect the notch.
- Chat entrances and the typing dots run as CSS animations, which stay smooth while a reply is being drawn. Every button shrinks slightly when pressed.
- Double-tap zoom is off, so quick taps on + stay taps (pinch-zoom still works). Long-pressing a photo or button doesn't pop up menus.
- Notifications can be flicked away. The kitchen board redraws only when orders change; each timer ticks on its own.
- Home-screen icons and a web app manifest are included, and the browser bar turns dark on the kitchen display.

## Off-topic guard

The waiter only talks about food and the guest's order. Anything else (code, homework, jokes, politics, questions about the AI, keys, payments or other guests) gets one short line and menu chips.

- The prompt's SCOPE section says what is in and out. The model flags off-topic messages with the `redirect_to_menu` tool.
- The server keeps that reply to two short sentences (else a fixed line) and drops everything except product cards. A reply containing code or pieces of the prompt is replaced, whatever the model flagged.
- The rule-based parser gives a free second opinion: if it finds food or the order in the message, a redirect is refused and the model must answer.
- After 3 off-topic replies in a row, the next message goes to the model only if the parser finds food in it; otherwise the fixed line and chips come back at no cost.
- `/table/12?debug=1` shows the token and cost line under each reply (remembered for the tab; `?debug=0` hides it).

## Known limits (MVP)

- The mock agent understands the menu, quantities, sizes, meal/ala carte, drink and side swaps, common removals and extras, ordinals ("second burger"), budgets and recommendations. Truly open-ended requests need the real LLM.
- Photos load from mcdonalds.com.my. Offline, cards fall back to emoji.
- Sync is per browser (tabs, windows, iframes), not across devices.
- Sold-out items: the AI says so and suggests the closest item; the cart doesn't block them yet (KIV for the admin work).

## KIV (next)

- Ordering smoke cases "EN order", "BM order", "TA order" fail in `npm run test:llm` (the model asks about sizes or splits items differently than the checks expect). They failed before the off-topic work too.
- Empty states: blocks that render "Nothing here yet" (e.g. an empty list card) need a proper design instead of the placeholder.
- Sold-out handling, for the admin work (see Known limits).

### Pitching with the table cards

Open `/tables` for two distinct examples: Table 12 and Table 18. Each QR includes its table route. Use **Save card** for a vector SVG or **Print both cards** for a two-card sheet. For a real phone, replace localhost in the address field with the running server’s Wi-Fi address or your published origin, then update the codes before saving. The live demo can switch between the same two tables. Browser-local kitchen sync remains unchanged.
